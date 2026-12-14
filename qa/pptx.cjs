// Office-free editable PowerPoint export of the evidence-derived slide source.
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');
const pptxgen=require('pptxgenjs');const JSZip=require('jszip');
const {root,output}=require('./lib.cjs');
async function main(){
  const source=path.resolve(root,process.env.QA_SLIDES_SOURCE||'docs/member5/slides.json');
  const destination=path.resolve(root,process.env.QA_PPTX_OUTPUT||'docs/member5/MEMBER5_PRESENTATION.pptx');
  if(!destination.startsWith(root+path.sep))throw Error('PPTX output must be inside the repository');
  const deck=JSON.parse(fs.readFileSync(source,'utf8'));
  const pptx=new pptxgen();pptx.layout='LAYOUT_WIDE';pptx.author='SC6106 project team (AI-assisted preparation)';
  pptx.subject='Local escrow system testing and acceptance evidence';pptx.title=deck.title;
  pptx.company='SC6106 coursework';pptx.lang='en-SG';
  pptx.theme={headFontFace:'Arial',bodyFontFace:'Arial',lang:'en-SG'};
  pptx.defineSlideMaster({title:'BODY',background:{color:'FFFFFF'},objects:[],slideNumber:{x:12.2,y:7.12,w:.5,h:.2,fontFace:'Arial',fontSize:10,color:'52677B'}});
  for(const [index,data] of deck.slides.entries()){
    const slide=pptx.addSlide(index? 'BODY':undefined);const cover=index===0;
    slide.background={color:cover?'122B46':'FFFFFF'};
    const color=cover?'FFFFFF':'122B46';
    slide.addText(data.title,{x:.65,y:cover?1.5:.45,w:12,h:cover?1.0:.65,fontFace:'Arial',fontSize:cover?44:32,bold:true,color,breakLine:false,objectName:'Title',margin:0});
    let bodyY=1.5;
    if(cover){slide.addText(data.subtitle,{x:.65,y:2.7,w:12,h:.5,fontSize:26,color,objectName:'Subtitle',margin:0});bodyY=3.6;}
    if(data.diagram){
      data.diagram.forEach((text,i)=>slide.addText(text,{shape:pptx.ShapeType.rect,x:i%2?7.2:.65,y:i<2?1.65:3.25,w:5.4,h:.85,
        fill:{color:'EFF5F8'},line:{color:'126D87'},fontSize:19,color:'122B46',align:'center',valign:'mid',margin:.1}));
      for(const [x,y,w,h] of [[6.05,2.08,1.15,0],[3.35,2.5,0,.75],[6.05,3.68,1.15,0]])slide.addShape(pptx.ShapeType.line,{x,y,w,h,line:{color:'126D87',width:1.5,endArrowType:'triangle'}});
      slide.addText('Transactions',{x:6.05,y:1.73,w:1.15,h:.25,fontSize:11,color:'52677B',align:'center'});
      slide.addText('Projection',{x:6.05,y:3.9,w:1.15,h:.25,fontSize:11,color:'52677B',align:'center'});
      bodyY=4.7;
    }
    if(data.table){
      const rows=[data.table.headers.map(text=>({text,options:{bold:true,color:'FFFFFF',fill:'122B46'}})),...data.table.rows];
      const rowH=.46;
      slide.addTable(rows,{x:.65,y:1.45,w:12.0,h:rows.length*rowH,rowH,colW:Array(data.table.headers.length).fill(12/data.table.headers.length),
        fontFace:'Arial',fontSize:18,color:'122B46',border:{type:'solid',pt:.5,color:'DCE3E9'},margin:.1,autoPage:false,verbose:false});
      bodyY=1.65+rows.length*rowH;
    }
    for(const line of data.lines||[]){
      const size=data.table?19:22;const height=line.length>110?.85:.65;
      slide.addText(line,{x:.82,y:bodyY,w:11.8,h:height,fontFace:'Arial',fontSize:size,color,bullet:{indent:size},hanging:5,margin:0,paraSpaceAfter:10,breakLine:false});
      bodyY+=height+.12;
    }
    slide.addText(cover?deck.date:data.sources.join(' / '),{x:.65,y:7.12,w:11.2,h:.24,fontSize:9,color:cover?'DCE3E9':'52677B',italic:cover,margin:0,objectName:'Source'});
    slide.addNotes(['Notes',...data.notes,'','','Sources',...data.sources]);
  }
  fs.mkdirSync(path.dirname(destination),{recursive:true});await pptx.writeFile({fileName:destination,compression:true});
  const zip=await JSZip.loadAsync(fs.readFileSync(destination));
  const names=Object.keys(zip.files);const slideNames=names.filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n));
  const noteNames=names.filter(n=>/^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(n));
  assert.equal(slideNames.length,deck.slides.length);assert.equal(noteNames.length,deck.slides.length);
  const encode=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  let tables=0;
  for(let i=0;i<deck.slides.length;i++){
    const xml=await zip.file(`ppt/slides/slide${i+1}.xml`).async('string');
    const notes=await zip.file(`ppt/notesSlides/notesSlide${i+1}.xml`).async('string');
    assert.ok(xml.includes(encode(deck.slides[i].title)),'saved slide title '+(i+1));
    for(const line of deck.slides[i].lines||[])assert.ok(xml.includes(encode(line)),'saved body text');
    for(const note of deck.slides[i].notes)assert.ok(notes.includes(encode(note)),'saved speaker notes');
    if(deck.slides[i].table){assert.ok(xml.includes('<a:tbl>'),'native editable table');tables++;}
  }
  const result={source:path.relative(root,source).replaceAll('\\','/'),output:path.relative(root,destination).replaceAll('\\','/'),
    sourceCommit:deck.sourceCommit,slides:slideNames.length,noteSlides:noteNames.length,nativeTables:tables,
    generator:'PPTXGenJS 4.0.1',status:'OOXML package, titles, body, native tables and notes verified',
    limitation:'Native PowerPoint/LibreOffice rendering and edit round-trip require manual validation on a host with a compatible viewer.'};
  fs.writeFileSync(path.join(output,'pptx-validation.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}
main().catch(error=>{console.error(error);process.exitCode=1});
