import path from 'node:path';

export async function tour({open,privateDesign,lighting,out,data,save}){
 const first=await open(1440,900,false,'editor','standard',true);
 const p=first.page;
 await p.locator('canvas').focus();const start=await p.evaluate(()=>realm.place.eye.toArray());
 await p.keyboard.down('w');
 try{
   await p.waitForFunction(start=>Math.hypot(realm.place.eye.x-start[0],realm.place.eye.z-start[2])>=1.4,start,{timeout:30000});
 }finally{await p.keyboard.up('w');}
 const after=await p.evaluate(()=>realm.place.eye.toArray());
 await p.mouse.move(830,445);await p.mouse.down();await p.mouse.move(748,450,{steps:16});await p.mouse.up();await p.waitForTimeout(700);
 await p.locator('#views').click();
 const named=p.locator('#panel button').filter({hasNotText:/Close|At the door/i}).first();
 const chosen=await named.textContent();await named.click();await p.waitForTimeout(1000);
 const beforePrivate=await p.evaluate(()=>realm.world.id);
 await privateDesign(p);await lighting(p,'dusk');await p.waitForTimeout(900);
 await p.locator('#views').click();
 const views=await p.locator('#panel button').allTextContents();
 const detail=views.find(n=>/table|setting|floral|guest/i.test(n))||views[1];
 await p.getByRole('button',{name:detail,exact:true}).click();await p.waitForTimeout(1500);
 data.actions={start,after,walkDistance:Math.hypot(...start.map((a,i)=>a-after[i])),firstView:chosen,privateView:detail,beforePrivate,afterPrivate:await p.evaluate(()=>realm.world.id),environment:await p.evaluate(()=>realm.world.environment.preset)};
 const clip=p.video();await first.context.close();await clip.saveAs(path.join(out,'walk-look-views-lighting.webm'));await clip.delete();save();
}
