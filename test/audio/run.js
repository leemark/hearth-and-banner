// node test/audio/run.js : opens index.html in headless Chrome or Edge and prints the report
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os'),{spawn}=require('child_process');
const T0=Date.now();const root=path.join(__dirname,'../..');let br;
const exe=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const done=c=>{br&&br.kill();setTimeout(()=>process.exit(c),300)};
const s=http.createServer((q,r)=>{if(q.method==='POST'){let b='';q.on('data',d=>b+=d).on('end',()=>{r.end();if(q.url==='/log')return process.env.V&&console.log(((Date.now()-T0)/1000).toFixed(1),b);console.log(b);done(0)});return}
 const f=path.join(root,q.url.split('?')[0]);if(!f.startsWith(root)||!fs.existsSync(f)){r.writeHead(404);return r.end()}r.setHeader('content-type',f.endsWith('.js')?'text/javascript':'text/html');r.end(fs.readFileSync(f))});
s.listen(0,'127.0.0.1',()=>{br=spawn(exe,['--headless=new','--mute-audio','--no-first-run','--autoplay-policy=no-user-gesture-required','--user-data-dir='+fs.mkdtempSync(path.join(os.tmpdir(),'hb-audio-')),`http://127.0.0.1:${s.address().port}/test/audio/index.html${process.argv[2]?'?'+process.argv[2]:''}`],{stdio:'ignore'})});
setTimeout(()=>{console.log('TIMEOUT');done(1)},150000);
