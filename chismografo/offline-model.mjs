// Chismógrafo pasa de mano en mano. Este módulo no hace solicitudes de red.
export const SCHEMA=1,MAX_DOCUMENT_BYTES=2*1024*1024,MAX_LINK=7000;
const fail=message=>{throw new Error(message);};
const text=(value,max,min=0)=>{if(typeof value!=='string'||value.length>max||value.trim().length<min)fail('Texto inválido o demasiado largo.');return value.trim();};
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('');
const validId=v=>typeof v==='string'&&/^[0-9a-f]{48}$/.test(v);
const id=v=>validId(v)?v:fail('Identificador inválido.');
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:fail('Documento inválido.');
const color=(v,d)=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)?v:d;
const pick=(v,l,d)=>l.includes(v)?v:d;
export const empty=()=>({schema:SCHEMA,profile:{alias:'',age:'unknown',ads:false},books:[],received:[]});
export const cover=(v={})=>{obj(v);return {sender:text(v.sender??'',45),kind:pick(v.kind,['profesional','italiana','romana','diario'],'profesional'),color:color(v.color,'#754296'),letterColor:color(v.letterColor,'#ffffff'),font:pick(v.font,['cursive','serif','system-ui','monospace','elegant','bold','light','romantic','retro','uppercase','rounded','school'],'cursive'),pageStyle:pick(v.pageStyle,['rayada','cuadriculada','blanca'],'rayada'),deco:pick(v.deco,['💖','🌸','⭐','🦋','🌴','😎','📒'],'💖')};};
export function questions(qs){
 if(!Array.isArray(qs)||qs.length<1||qs.length>200)fail('La libreta requiere entre 1 y 200 preguntas.');
 const ids=new Set(),catalog=new Set();let own=0;
 return qs.map(q=>{obj(q);const qid=text(q.id,48,1);if(!/^[\w-]+$/.test(qid)||ids.has(qid)||['__proto__','constructor','prototype'].includes(qid))fail('Pregunta duplicada o inválida.');ids.add(qid);
 const origin=q.origin===null?null:q.origin;
 if(origin===null){if(++own>100)fail('Máximo 100 preguntas propias.');}else{if(!Number.isInteger(origin)||origin<0||origin>=100||catalog.has(origin))fail('Catálogo inválido.');catalog.add(origin);}
 return {id:qid,origin,text:text(q.text,250,1)};});
}
export function newBook(db,design,qs){if(db.books.length>=50)fail('Máximo 50 libretas en este teléfono; exporta o elimina alguna.');const book={id:token(),title:text(design.title,55,1),cover:cover(design.cover),questions:questions(qs),invitations:[],responses:[]};db.books.push(book);return book;}
export function editBook(book,design,qs){book.title=text(design.title,55,1);book.cover=cover(design.cover);book.questions=questions(qs);return book;}
export function issue(book){
 if(book.invitations.length>=200)fail('Máximo 200 invitaciones por libreta.');
 const invite={schema:SCHEMA,kind:'murgui-invite',bookId:id(book.id),invitationId:token(),title:text(book.title,55,1),cover:cover(book.cover),questions:questions(book.questions)};
 // Keep immutable snapshot for matching returned responses even after edits.
 book.invitations.push({invite,used:false,revoked:false});return invite;
}
export function validateInvite(v){obj(v);if(v.schema!==SCHEMA||v.kind!=='murgui-invite')fail('No es una invitación MURGUI compatible.');
 return {schema:SCHEMA,kind:v.kind,bookId:id(v.bookId),invitationId:id(v.invitationId),title:text(v.title,55,1),cover:cover(v.cover),questions:questions(v.questions)};}
export function receive(db,raw){const invite=validateInvite(raw);
 if(db.books.some(b=>b.id===invite.bookId))fail('Esta es tu propia libreta. Envíala a otra persona.');
 const existing=db.received.find(r=>r.invite.invitationId===invite.invitationId);
 if(existing){if(existing.invite.bookId!==invite.bookId||JSON.stringify(existing.invite)!==JSON.stringify(invite))fail('Invitación distinta con el mismo identificador.');return existing;}
 if(db.received.length>=100)fail('Máximo 100 libretas recibidas; elimina alguna.');
 const r={invite,alias:'',answers:{},page:0,done:false};db.received.push(r);return r;
}
export function makeResponse(received){const i=validateInvite(received.invite);
 const answers=i.questions.map(q=>({id:q.id,value:text(received.answers[q.id]??'',2000)}));
 return {schema:SCHEMA,kind:'murgui-response',bookId:i.bookId,invitationId:i.invitationId,alias:text(received.alias||'Anónimo',45,1),answers,font:pick(received.font,['cursive','serif','system-ui','monospace','elegant','bold','light','romantic','retro','uppercase','rounded','school'],'system-ui'),color:color(received.color,'#31517c')};}
export function importResponse(db,v){
 obj(v);if(v.schema!==SCHEMA||v.kind!=='murgui-response')fail('No es una firma MURGUI compatible.');
 const book=db.books.find(b=>b.id===id(v.bookId));if(!book)fail('No tienes la libreta original de esta firma.');
 const row=book.invitations.find(i=>i.invite.invitationId===id(v.invitationId));if(!row||row.revoked)fail('La invitación no existe o fue revocada en este teléfono.');
 if(row.used)fail('Esta firma ya fue recibida.');
 if(!Array.isArray(v.answers)||v.answers.length!==row.invite.questions.length)fail('Las preguntas de la firma no coinciden con la invitación.');
 const map=new Map();for(const a of v.answers){obj(a);const qid=text(a.id,48,1);if(map.has(qid))fail('Respuesta duplicada.');map.set(qid,text(a.value,2000));}
 if(row.invite.questions.some(q=>!map.has(q.id)))fail('La firma no corresponde a las preguntas originales.');
 const response={invitationId:v.invitationId,number:book.responses.length+1,alias:text(v.alias,45,1),questions:row.invite.questions.map(q=>q.text),answers:Object.fromEntries(row.invite.questions.map((q,i)=>[i,map.get(q.id)])),font:pick(v.font,['cursive','serif','system-ui','monospace','elegant','bold','light','romantic','retro','uppercase','rounded','school'],'system-ui'),color:color(v.color,'#31517c')};
 row.used=true;book.responses.push(response);return {book,response};
}
export function revoke(book,invitationId){const r=book.invitations.find(i=>i.invite.invitationId===invitationId);if(!r||r.used)fail('No se puede revocar esta invitación.');r.revoked=true;}
const enc=new TextEncoder(),dec=new TextDecoder();
function b64(bytes){let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(str).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
function unb64(s){if(typeof s!=='string'||s.length>MAX_DOCUMENT_BYTES*2||!/^[A-Za-z0-9_-]+$/.test(s))fail('Enlace inválido.');const b=s.replace(/-/g,'+').replace(/_/g,'/');return Uint8Array.from(atob(b.padEnd(Math.ceil(b.length/4)*4,'=')),c=>c.charCodeAt(0));}
export function serialize(value){const raw=JSON.stringify(value);if(enc.encode(raw).byteLength>MAX_DOCUMENT_BYTES)fail('Documento demasiado grande.');return raw;}
export function parseDocument(raw){if(typeof raw!=='string'||enc.encode(raw).byteLength>MAX_DOCUMENT_BYTES)fail('Documento demasiado grande o inválido.');const value=JSON.parse(raw);obj(value);if(value.schema!==SCHEMA||!['murgui-invite','murgui-response'].includes(value.kind))fail('Documento MURGUI incompatible.');return value;}
export async function encodePayload(value){const bytes=enc.encode(serialize(value));if(typeof CompressionStream==='function'){const packed=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());return 'g.'+b64(packed);}return 'j.'+b64(bytes);}
export async function decodePayload(payload){
 if(typeof payload!=='string'||payload.length>MAX_DOCUMENT_BYTES*2)fail('Enlace inválido.');
 const flag=payload.slice(0,2),bytes=unb64(payload.slice(2));if(flag==='j.')return parseDocument(dec.decode(bytes));
 if(flag!=='g.'||typeof DecompressionStream!=='function')fail('Enlace comprimido no compatible. Usa el archivo compartido.');
 const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();const chunks=[];let size=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>MAX_DOCUMENT_BYTES){await reader.cancel();fail('Documento descomprimido demasiado grande.');}chunks.push(value);}}finally{reader.releaseLock();}
 return parseDocument(dec.decode(await new Blob(chunks).arrayBuffer()));
}
export async function linkFor(value,base){const u=new URL(base);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)))fail('Falta página segura para enlaces.');
 u.search='';u.hash='m='+await encodePayload(value);return u.href.length<=MAX_LINK?u.href:null;}
