from pathlib import Path
import shutil,sys
root=Path(sys.argv[1] if len(sys.argv)>1 else '.').resolve(); src=Path(__file__).parent
p=root/'src/world/cyclist.js'; s=p.read_text()
if 'attachAssets' in s: raise SystemExit('Patch already installed')
for a in ['this.lean = 0','this.crank.rotation.x = -this.pose.crank','this.mesh.skeleton.dispose()']:
 if a not in s: raise SystemExit('Incompatible cyclist.js: '+a)
shutil.copy2(p,p.with_suffix('.js.bak'))
for folder in ['public/models','src/world']:
 for f in (src/folder).iterdir():
  dest=root/folder/f.name;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(f,dest)
s=s.replace("constructor(kit = PLAYER_KIT, detail = true)", "constructor(kit = PLAYER_KIT, detail = true, useAssets = kit === PLAYER_KIT)")
s="import { attachAssets } from './assetCyclist.js'\n"+s
s=s.replace('this.lean = 0','this.lean = 0\n    if (useAssets && detail) attachAssets(this).then(a => { if(this.assetDisposed) { a.dispose(); return } this.assetVisual = a }).catch(e => console.warn("COL assets:", e))')
s=s.replace('this.crank.rotation.x = -this.pose.crank','this.crank.rotation.x = -this.pose.crank\n    if (this.assetVisual) { try { this.assetVisual.update(); this.mesh.visible = false } catch(e) { this.assetVisual.dispose(); this.assetVisual = null; this.mesh.visible = true; console.warn(e) } }')
s=s.replace('this.mesh.skeleton.dispose()','this.assetDisposed = true\n    this.assetVisual?.dispose()\n    this.mesh.skeleton.dispose()');p.write_text(s)
renderer=root/"src/world/renderer.js"
renderer.write_text(renderer.read_text().replace("new Cyclist(resolveKit(loadLook()))","new Cyclist(resolveKit(loadLook()), true, true)"))
print('Installed. Run npm run dev. Backup:',p.with_suffix('.js.bak'))
