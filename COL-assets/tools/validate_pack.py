"""Run from anywhere: python tools/validate_pack.py"""
import hashlib, json, struct
from pathlib import Path
root = Path(__file__).resolve().parents[1]
manifest = json.loads((root/'manifest.json').read_text(encoding='utf-8'))
expected=set()
clips=0
for asset in manifest['assets']:
    assert asset['license']=='CC0-1.0'
    clips+=len(asset['animations'])
    for lod in asset['lods']:
        p=root/lod['path']; expected.add(p.resolve())
        data=p.read_bytes()
        assert len(data)==lod['bytes'], p
        assert hashlib.sha256(data).hexdigest()==lod['sha256'],p
        assert struct.unpack_from('<4sII',data)==(b'glTF',2,len(data)),p
        n,t=struct.unpack_from('<II',data,12)
        assert t==0x4e4f534a,p
        spec=json.loads(data[20:20+n])
        assert all('uri' not in buf for buf in spec.get('buffers',[])),p
        assert all('uri' not in im or im['uri'].startswith('data:') for im in spec.get('images',[])),p
assert expected=={p.resolve() for p in (root/'assets').rglob('*.glb')}
print(f'OK: {len(manifest["assets"])} assets, {len(expected)} GLB, {clips} animation clips.')
