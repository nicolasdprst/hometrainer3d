import { Group, Vector3, Quaternion, Box3, TextureLoader, SRGBColorSpace, MeshStandardMaterial } from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { FRONT, REAR, BB } from './bicycle.js'
const base = (import.meta.env?.BASE_URL ?? '/') + 'models/'
const v = () => new Vector3(), q = () => new Quaternion()
const pos = o => o.getWorldPosition(v())
const pairs = [['Hips','Spine',19,4],['Spine','Spine1',4,11],['Spine1','Spine2',4,11],['Spine2','Neck',4,11]]
// Directions in the procedural rig; all coordinates are relative to its mesh.
const limbs = [['LeftUpLeg','LeftLeg',5,6],['LeftLeg','LeftFoot',6,7],['RightUpLeg','RightLeg',8,9],['RightLeg','RightFoot',9,10],['LeftArm','LeftForeArm',12,13],['LeftForeArm','LeftHand',13,14],['RightArm','RightForeArm',15,16],['RightForeArm','RightHand',16,17]]
export async function attachAssets(cyclist) {
 const [human, texture, gltf] = await Promise.all([new FBXLoader().loadAsync(base+'rider.fbx'),new TextureLoader().loadAsync(base+'rider.png'),new GLTFLoader().loadAsync(base+'bike.glb')]);
 texture.colorSpace=SRGBColorSpace;
 const bones=cyclist.mesh.skeleton.bones;
 const find=n=>{let b;human.traverse(o=>{if(o.isBone&&o.name.replace(/^.*:/,'').replace(/^mixamorig/,'')===n)b=o});return b};
 const hips=find('Hips'); if(!hips) throw Error('Mixamo hips missing');
 const box=new Box3().setFromObject(human); const height=box.max.y-box.min.y; if(!(height>0))throw Error('Invalid rider height');
 human.scale.multiplyScalar(1.76/height); human.rotation.y=Math.PI; human.updateMatrixWorld(true);
 const holder=new Group();holder.add(human);holder.updateMatrixWorld(true);
 human.traverse(o=>{if(o.isMesh){o.material=new MeshStandardMaterial({map:texture,roughness:.8});o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;}});
 const rest=new Map(); human.traverse(o=>{if(o.isBone)rest.set(o,o.quaternion.clone())});
 const mapping=limbs.map(([a,b,i,j])=>{const bone=find(a),child=find(b);if(!bone||!child)throw Error('Missing '+a);return {bone,child,i,j}});
 const spine=find('Spine'), neck=find('Neck'); if(!spine||!neck)throw Error('Missing spine');
 const bike=gltf.scene; const front=bike.getObjectByName('front_wheel'), rear=bike.getObjectByName('free_wheel'), crank=bike.getObjectByName('bracket002'); if(!front||!rear||!crank)throw Error('Missing bicycle parts');
 bike.updateMatrixWorld(true); const f=pos(front),r=pos(rear);const scale=(REAR[2]-FRONT[2])/(r.z-f.z);bike.scale.setScalar(scale);bike.position.set(-f.x*scale,FRONT[1]-f.y*scale,FRONT[2]-f.z*scale);
 const wheelPivot=(obj)=>{const pivot=new Group();pivot.position.copy(obj.position);bike.add(pivot);obj.position.set(0,0,0);pivot.add(obj);return pivot};
 const fw=wheelPivot(front),rw=wheelPivot(rear),cw=wheelPivot(crank);
 const visual=new Group();visual.add(holder,bike);cyclist.root.add(visual);
 const aim=(bone,child,target)=>{holder.updateMatrixWorld(true);const current=pos(child).sub(pos(bone)).normalize();if(target.lengthSq()<1e-10)return;const world=bone.getWorldQuaternion(q());const parent=bone.parent.getWorldQuaternion(q());bone.quaternion.copy(parent.invert().multiply(q().setFromUnitVectors(current,target.normalize()).multiply(world)));};
 const direction=(a,b)=>bones[b].position.clone().sub(bones[a].position).applyQuaternion(visual.getWorldQuaternion(q()));
 return {update(){visual.rotation.copy(cyclist.mesh.rotation);for(const [b,r] of rest)b.quaternion.copy(r);human.position.set(0,0,0);holder.updateMatrixWorld(true);const local=holder.worldToLocal(pos(hips));human.position.copy(bones[19].position).sub(local);holder.updateMatrixWorld(true);aim(spine,neck,direction(19,11));for(const m of mapping)aim(m.bone,m.child,direction(m.i,m.j));fw.rotation.x=cyclist.wheels[0].rotation.x;rw.rotation.x=cyclist.wheels[1].rotation.x;cw.rotation.x=cyclist.crank.rotation.x;},dispose(){visual.removeFromParent();visual.traverse(o=>{if(o.isMesh){o.geometry.dispose();for(const m of [].concat(o.material))m.dispose();}});texture.dispose();}};
}
