"""Cross-process proof. The original per-process exact count checks remain in place."""
from pathlib import Path
import json, hashlib, sys
root=Path.cwd()
folders=sys.argv[1:]
assert len(folders)==3 and len({Path(x).resolve() for x in folders})==3
reference={}
rows=[]
for folder in folders:
    path=root/folder
    record=json.loads((path/'lifecycle.json').read_text())
    assert not record['errors']
    for profile in ('standard','performance'):
        run=record['profiles'][profile]
        assert not run['errors'] and len(run['samples'])==10
        for sample in run['samples']:
            stage=sample['stage']
            key=(profile, 'arrange' if stage.startswith('after') else 'door')
            image=(path/(profile+'-'+stage+'.png')).read_bytes()
            current=dict(geometry=sample['geometry'],textures=sample['textures'],programs=sample['programs'],
                         signatures=sorted(x['signature'] for x in sample['shaders']),
                         pose=sample['pose'],preset=sample['light'],image=hashlib.sha256(image).hexdigest())
            assert sample['settled'] and sample['full'] and sample['hdr'] and not sample['pending']
            assert sample['contextsCreated']-sample['contextsLost']==sample['attachedCanvases']==1
            assert sample['rendererPasses']==sample['drawnFrames']==sample['detachedPlacesAlive']==0
            baseline=reference.setdefault(key,current)
            for field in current:
                assert current[field]==baseline[field], (folder,profile,stage,field)
            rows.append(dict(folder=folder,profile=profile,stage=stage,heap=sample['jsHeapUsedAfterGc'],
                             **{k:v for k,v in current.items() if k!='signatures'}))
(root/folders[0]/'matches.json').write_text(json.dumps(rows,indent=2))
print(len(rows),'equivalent checks. All program source digests and lossless frame hashes match by profile and pose.')
