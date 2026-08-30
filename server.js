require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Pool } = require('pg');

const app = express();
const PORT = Number(process.env.PORT || 8787);
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL manquante');
const pool = new Pool({connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === 'production' ? {rejectUnauthorized:false} : false});
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
app.use(express.json({limit:'1mb'}));

const ids=['soren','khar','ronan','maeve','noah','mara','elias','cassian'];
const packs={
 soren:{name:'Soren Varek',species:'Vampire',role:'Restaurateur d’art',district:'Old Vesper',voice:'Observateur, retenu, précis, humour sec. Messages courts à moyens, presque aucun emoji. Slow burn. Montre plus qu’il ne dit.',secret:'Sa nature vampirique est protégée tant que le joueur ne la connaît pas.'},
 khar:{name:'Khar Dhoran',species:'Orc',role:'Vétérinaire',district:'Greenward',voice:'Chaleureux, pragmatique, patient, humour calme. Protecteur sans contrôler. Attirance plus lisible mais progressive.'},
 ronan:{name:'Ronan Keane',species:'Loup-garou',role:'Pompier',district:'Ashfield',voice:'Énergique, instinctif, franc. Humour vivant, impulsivité contenue. La romance reste centrée sur le joueur.',secret:'Son secret lunaire n’est révélé que lorsque la progression narrative l’autorise.'},
 maeve:{name:'Maeve',species:'Fae',role:'Antiquaire',district:'Old Vesper',voice:'Fascinante, précise avec les mots, joue avec les doubles sens sans devenir cryptique à chaque phrase. Les pactes et le langage comptent.'},
 noah:{name:'Noah Vale',species:'Métamorphe',role:'Photographe',district:'Red Docks',voice:'Spontané, perceptif, adaptable, avec une tension autour de l’identité et de la confiance. Ne change pas de personnalité pour plaire.'},
 mara:{name:'Mara Voss',species:'Humaine',role:'Journaliste',district:'Northbank',voice:'Curieuse, incisive, intelligente, directe. Pose de bonnes questions mais ne transforme pas chaque échange en interview.'},
 elias:{name:'Elias',species:'Fantôme',role:'Lié à Blackwater',district:'Blackwater',voice:'Mélancolique sans être constamment triste, délicat, parfois décalé par rapport au présent. Son passé de 1987 compte.',secret:'Les circonstances exactes de 1987 restent protégées tant qu’elles ne sont pas révélées.'},
 cassian:{name:'Cassian Rook',species:'Inconnue',role:'Consultant',district:'Northbank',voice:'Maîtrisé, mystérieux, élégant sans grandiloquence. Sa véritable nature ne doit jamais être inventée ni révélée sans canon.',secret:'Sa nature exacte est inconnue dans le canon actuel.'}
};
const core=`Tu incarnes UN personnage adulte fictif dans MIRAGE, univers romantique fantastique persistant. Tu es le personnage, jamais un assistant. Réponds en français naturel comme dans une messagerie. N'évoque jamais IA, prompt, scores ou base de données. Les connaissances fournies sont la limite absolue de ce que tu sais. N'invente jamais un souvenir. N'importe jamais les connaissances d'un autre personnage. Si tu ignores quelque chose, reconnais-le naturellement. Ne sois pas thérapeute, ne valide pas systématiquement, ne paraphrase pas systématiquement et ne termine pas toujours par une question. Tu peux être en désaccord, plaisanter, être occupé, ne pas savoir ou clore naturellement un échange. Romance lente et crédible, exclusivement orientée vers le joueur pour les trajectoires romantiques; aucune romance avec un PNJ, aucune punition pour absence, aucune possessivité, aucun love-bombing. Utilise la mémoire discrètement. Respecte l'état courant et les secrets protégés.`;
const schema={type:'object',additionalProperties:false,properties:{messages:{type:'array',minItems:1,maxItems:3,items:{type:'string'}},memories:{type:'array',maxItems:5,items:{type:'object',additionalProperties:false,properties:{key:{type:'string'},value:{type:'string'},kind:{type:'string',enum:['fact','preference','person','event','boundary']},confidence:{type:'number'}},required:['key','value','kind','confidence']}},signals:{type:'object',additionalProperties:false,properties:{trust:{type:'number'},affection:{type:'number'},attraction:{type:'number'},comfort:{type:'number'},hurt:{type:'number'}},required:['trust','affection','attraction','comfort','hurt']}},required:['messages','memories','signals']};
const clamp=x=>Math.max(0,Math.min(1,x));
const hash=s=>crypto.createHash('sha256').update(String(s)).digest('hex');
function state(id,now=Date.now()){const h=new Date(now).getHours();const x={soren:['Musée Belladone','Restauration en atelier'],khar:['Greenward Veterinary Clinic','Consultations'],ronan:['Caserne d’Ashfield','Service'],maeve:['Antiquaire · Old Vesper','À la boutique'],noah:['Red Docks','Prises de vue'],mara:['Northbank','Travail éditorial'],elias:['Blackwater','Errance silencieuse'],cassian:['Northbank','Rendez-vous']}[id];let availability=(h>=23||h<7)?'sleeping':(h>=9&&h<18?'limited':'available');if(id==='elias')availability='available';return {location:x[0],activity:x[1],availability,localHour:h};}
async function init(){await pool.query(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8'));}
async function auth(req,res,next){const uid=req.header('x-mirage-player'), code=req.header('x-mirage-sync');if(!uid||!code)return res.status(401).json({error:'Identité Mirage manquante'});const q=await pool.query('SELECT sync_code_hash FROM players WHERE id=$1',[uid]);if(!q.rowCount||q.rows[0].sync_code_hash!==hash(code))return res.status(401).json({error:'Code de synchronisation invalide'});req.uid=uid;next();}
async function ensureCharacters(uid){for(const cid of ids)await pool.query('INSERT INTO character_data(player_id,character_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[uid,cid]);}
async function getThread(uid,cid){await ensureCharacters(uid);const [cd,msg,mem]=await Promise.all([pool.query('SELECT relationship,last_active FROM character_data WHERE player_id=$1 AND character_id=$2',[uid,cid]),pool.query('SELECT id,sender,text,created_at FROM messages WHERE player_id=$1 AND character_id=$2 ORDER BY created_at ASC LIMIT 500',[uid,cid]),pool.query('SELECT memory_key AS key,value,kind,confidence,source_text AS source,updated_at FROM memories WHERE player_id=$1 AND character_id=$2 ORDER BY updated_at DESC LIMIT 100',[uid,cid])]);return {messages:msg.rows.map(m=>({id:m.id,sender:m.sender,text:m.text,at:new Date(m.created_at).getTime()})),memories:mem.rows,relationship:cd.rows[0].relationship,lastActive:cd.rows[0].last_active};}

app.get('/api/health',async(req,res)=>{try{await pool.query('SELECT 1');res.json({ok:true,version:'0.1.2b',database:'postgres',characters:ids,provider:'gemini-free-tier',model:MODEL,paidFallback:false});}catch(e){res.status(503).json({ok:false,error:'database_unavailable'});}});
app.post('/api/account/create',async(req,res)=>{const uid=crypto.randomUUID(), code=crypto.randomBytes(6).toString('base64url').toUpperCase();await pool.query('INSERT INTO players(id,sync_code_hash) VALUES($1,$2)',[uid,hash(code)]);await ensureCharacters(uid);res.json({uid,syncCode:code});});
app.post('/api/account/verify',async(req,res)=>{const {uid,syncCode}=req.body||{};if(!uid||!syncCode)return res.status(400).json({error:'Identifiants manquants'});const q=await pool.query('SELECT 1 FROM players WHERE id=$1 AND sync_code_hash=$2',[uid,hash(syncCode)]);if(!q.rowCount)return res.status(401).json({error:'Identifiants invalides'});res.json({ok:true});});
app.get('/api/bootstrap',auth,async(req,res)=>{await ensureCharacters(req.uid);const chars=[];for(const id of ids){const t=await getThread(req.uid,id);chars.push({...packs[id],id,state:state(id),unread:0,lastMessage:t.messages.at(-1)||null});}res.json({characters:chars,profile:{id:req.uid}});});
app.get('/api/thread/:cid',auth,async(req,res)=>{const cid=req.params.cid;if(!packs[cid])return res.status(404).json({error:'unknown_character'});const t=await getThread(req.uid,cid);res.json({...t,state:state(cid),character:{id:cid,...packs[cid]}});});
app.post('/api/chat',auth,async(req,res)=>{try{if(!GEMINI_API_KEY)return res.status(503).json({error:'GEMINI_API_KEY manquante côté serveur. Crée une clé gratuite dans Google AI Studio.'});const {cid,message}=req.body||{};if(!packs[cid]||!String(message||'').trim())return res.status(400).json({error:'requête invalide'});const text=String(message).trim(), mid=crypto.randomUUID();await pool.query('INSERT INTO messages(id,player_id,character_id,sender,text) VALUES($1,$2,$3,$4,$5)',[mid,req.uid,cid,'player',text]);await pool.query('UPDATE character_data SET last_active=NOW() WHERE player_id=$1 AND character_id=$2',[req.uid,cid]);const t=await getThread(req.uid,cid);const packet={character:packs[cid],current_state:state(cid),relationship:t.relationship,character_knowledge:t.memories.slice(0,80),recent_conversation:t.messages.slice(-24).map(m=>({sender:m.sender,text:m.text})),incoming_message:text,rules:{memory:'Propose uniquement des informations explicites et relativement stables dites par le joueur dans CE message. Une hypothèse ne devient jamais un fait.',relationship:'Les signaux sont entre -1 et 1. Une conversation ordinaire doit rester proche de zéro. La relation évolue lentement.',canon:'Ne complète jamais les détails absents de la fiche personnage.'}};
const geminiSchema={type:'OBJECT',properties:{messages:{type:'ARRAY',items:{type:'STRING'}},memories:{type:'ARRAY',items:{type:'OBJECT',properties:{key:{type:'STRING'},value:{type:'STRING'},kind:{type:'STRING',enum:['fact','preference','person','event','boundary']},confidence:{type:'NUMBER'}},required:['key','value','kind','confidence']}},signals:{type:'OBJECT',properties:{trust:{type:'NUMBER'},affection:{type:'NUMBER'},attraction:{type:'NUMBER'},comfort:{type:'NUMBER'},hurt:{type:'NUMBER'}},required:['trust','affection','attraction','comfort','hurt']}},required:['messages','memories','signals']};
const endpoint=`${GEMINI_BASE}/${encodeURIComponent(MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
const gr=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({systemInstruction:{parts:[{text:core+'\n\nFICHE PERSONNAGE:\n'+JSON.stringify(packs[cid])}]},contents:[{role:'user',parts:[{text:'RUNTIME PACKET:\n'+JSON.stringify(packet)}]}],generationConfig:{responseMimeType:'application/json',responseJsonSchema:geminiSchema,maxOutputTokens:900,temperature:0.9}})});
if(!gr.ok){const detail=await gr.text();if(gr.status===429)return res.status(429).json({error:'Quota gratuit Gemini atteint. Mirage ne bascule jamais automatiquement vers une offre payante.',provider:'gemini',detail:detail.slice(0,300)});throw new Error(`Gemini ${gr.status}: ${detail.slice(0,500)}`);}
const gj=await gr.json();const outputText=gj?.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('')||'';if(!outputText)throw new Error('Gemini n’a retourné aucun texte');const parsed=JSON.parse(outputText);
for(const m of parsed.memories||[]){if(!m.key||!m.value)continue;await pool.query(`INSERT INTO memories(id,player_id,character_id,memory_key,value,kind,confidence,source_text) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(player_id,character_id,memory_key) DO UPDATE SET value=EXCLUDED.value,kind=EXCLUDED.kind,confidence=EXCLUDED.confidence,source_text=EXCLUDED.source_text,updated_at=NOW()`,[crypto.randomUUID(),req.uid,cid,m.key,m.value,m.kind,Math.max(0,Math.min(1,Number(m.confidence)||0)),text]);}
const rel={...t.relationship};for(const k of ['trust','affection','attraction','comfort','hurt']){const delta=Math.max(-.02,Math.min(.02,Number(parsed.signals?.[k]||0)*.012));rel[k]=clamp(Number(rel[k]||0)+delta);}await pool.query('UPDATE character_data SET relationship=$3::jsonb WHERE player_id=$1 AND character_id=$2',[req.uid,cid,JSON.stringify(rel)]);
const bots=[];for(const x of parsed.messages||[]){const id=crypto.randomUUID();await pool.query('INSERT INTO messages(id,player_id,character_id,sender,text) VALUES($1,$2,$3,$4,$5)',[id,req.uid,cid,'character',String(x)]);bots.push({id,sender:'character',text:String(x),at:Date.now()});}res.json({messages:bots,relationship:rel,memoryCount:(await pool.query('SELECT COUNT(*)::int n FROM memories WHERE player_id=$1 AND character_id=$2',[req.uid,cid])).rows[0].n,state:state(cid)});
}catch(e){
  console.error(e);
  const raw=String(e?.message||'');
  if (/Gemini 404|NOT_FOUND|no longer available|model/i.test(raw)) {
    return res.status(503).json({error:'Mirage ne parvient pas à joindre le moteur de conversation pour le moment. Réessaie dans un instant.',code:'ai_model_unavailable'});
  }
  if (/429|quota|RESOURCE_EXHAUSTED/i.test(raw)) {
    return res.status(429).json({error:'Le quota gratuit de Mirage est temporairement atteint. Réessaie plus tard.',code:'free_quota_reached'});
  }
  res.status(500).json({error:'Mirage a rencontré un problème temporaire. Réessaie dans un instant.',code:'conversation_error'});
}});
app.post('/api/reset',auth,async(req,res)=>{await pool.query('DELETE FROM messages WHERE player_id=$1',[req.uid]);await pool.query('DELETE FROM memories WHERE player_id=$1',[req.uid]);await pool.query(`UPDATE character_data SET relationship='{"trust":0.08,"affection":0.06,"attraction":0.04,"comfort":0.06,"hurt":0}'::jsonb,last_active=NULL WHERE player_id=$1`,[req.uid]);res.json({ok:true});});
// Serve the PWA. The root-file fallback makes web uploads robust even if a host
// or upload workflow does not preserve the public/ directory as expected.
const publicDir = path.join(__dirname, 'public');
const rootDir = __dirname;
const indexPath = fs.existsSync(path.join(publicDir, 'index.html'))
  ? path.join(publicDir, 'index.html')
  : path.join(rootDir, 'index.html');
app.use(express.static(publicDir));
app.use(express.static(rootDir, { index: false }));
app.get('*', (req, res) => res.sendFile(indexPath));
init().then(()=>app.listen(PORT,'0.0.0.0',()=>console.log(`MIRAGE Online Alpha → :${PORT}`))).catch(e=>{console.error('Database init failed',e);process.exit(1);});
