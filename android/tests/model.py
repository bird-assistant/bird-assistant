"""Run packaged samples through the pinned classifier, outside the Android runtime."""
import io,json,zipfile
from pathlib import Path
import numpy as np
from ai_edge_litert.interpreter import Interpreter
from PIL import Image, ImageOps

apk=Path(__file__).resolve().parents[1]/'.build/Yuji-0.1.0.apk'
with zipfile.ZipFile(apk) as z:
    labels=json.loads(z.read("assets/birds.json"))
    net=Interpreter(model_content=z.read('assets/bird.tflite'))
    net.allocate_tensors()
    inp=net.get_input_details()[0]
    out=net.get_output_details()[0]
    assert list(inp['shape'])==[1,224,224,3] and inp['dtype']==np.uint8
    assert list(out['shape'])==[1,965] and out['quantization']==(1/256,0)
    for photo,latin in [('mandarin-water','Aix galericulata'),('common-kingfisher','Alcedo atthis')]:
        src=Image.open(io.BytesIO(z.read('assets/'+photo+'.jpg'))).convert('RGB')
        tile=ImageOps.fit(src,(224,224),Image.Resampling.BILINEAR)
        net.set_tensor(inp['index'],np.asarray(tile)[None])
        net.invoke()
        index=int(net.get_tensor(out['index'])[0].argmax())
        assert index<964 and labels[index][1]==latin
        print(photo,labels[index][0],latin)
