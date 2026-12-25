// node test/ui/shoot.js <outdir> scenario@WxH ...   (prefix "real:" runs the whole game with test/ui/drive.js)
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process'),url=require('url');
const root=path.resolve(__dirname,'../..'),out=path.resolve(process.argv[2]);fs.mkdirSync(out,{recursive:true});
const html=fs.readFileSync(root+'/index.html','utf8').replace('<head>','<head><base href="../../">');
const errs='<script>addEventListener("error",e=>{console.log("PAGEERR "+(e.message||(e.target&&e.target.src))+" "+(e.filename||"")+":"+(e.lineno||""))},true)</script>';
fs.writeFileSync(__dirname+'/mock.html',html.replace(/<script src="js\/(sim|ai|view|main|audio|mapgen)\.js"><\/script>\n/g,'').replace('<script src="js/data.js"></script>',errs+'<script src="js/data.js"></script><script src="test/ui/mock.js"></script>'));
fs.writeFileSync(__dirname+'/real.html',html.replace('<script src="js/data.js">',errs+'<script src="js/data.js">').replace('</body>','<script src="test/ui/drive.js"></script></body>'));
for(const a of process.argv.slice(3)){const m=a.match(/^(real:)?(\w+)@(\d+)x(\d+)$/),W=+m[3],H=+m[4],page=m[1]?'real':'mock';
 const u=url.pathToFileURL(__dirname+'/'+page+'.html').href+'#'+m[2];let target=u;
 const w=__dirname+'/wrap'+process.pid+'.html';fs.writeFileSync(w,`<body style="margin:0;background:#888"><iframe src="${u}" style="border:0;width:${W}px;height:${H}px"></iframe>`);
 if(W<600)target=url.pathToFileURL(w).href;
 const f=path.join(out,(m[1]?'real-':'')+m[2]+'-'+W+'x'+H+'.png');
 const r=spawnSync('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--hide-scrollbars','--enable-logging=stderr','--user-data-dir='+path.join(out,'prof'+process.pid),'--window-size='+Math.max(W,500)+','+H,'--virtual-time-budget='+(m[1]?9000:2500),'--screenshot='+f,target],{encoding:'utf8',timeout:90000});
 console.log(a,fs.existsSync(f)?'ok':'NO SHOT',(r.stderr||'').split('\n').filter(l=>/PAGEERR|CONSOLE|Uncaught/.test(l)).slice(0,6).join('\n'));}

try{fs.unlinkSync(__dirname+'/wrap'+process.pid+'.html')}catch(e){}
