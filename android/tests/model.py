"""Run packaged samples through the pinned classifier, outside the Android runtime."""
import io,json,zipfile
from pathlib import Path
import numpy as np
from ai_edge_litert.interpreter import Interpreter
from PIL import Image, ImageOps

apk=Path(__file__).resolve().parents[1]/'.build/Yuji-0.5.42.apk'
with zipfile.ZipFile(apk) as z:
    labels=json.loads(z.read("assets/birds.json"))
    net=Interpreter(model_content=z.read('assets/bird.tflite'))
    net.allocate_tensors()
    inp=net.get_input_details()[0]
    out=net.get_output_details()[0]
    assert list(inp['shape'])==[1,224,224,3] and inp['dtype']==np.uint8
    assert list(out['shape'])==[1,965] and out['quantization']==(1/256,0)
    def check_views(tile,latin):
        views=[]
        for view in [tile,ImageOps.mirror(tile)]:
            net.set_tensor(inp['index'],np.asarray(view)[None])
            net.invoke()
            views.append(net.get_tensor(out['index'])[0].astype(np.int32))
        for scores in [views[0],views[0]+views[1]]:
            index=int(scores.argmax())
            assert index<964 and labels[index][1]==latin,(latin,index)
        return index
    for photo,latin in [('mandarin-water','Aix galericulata'),('common-kingfisher','Alcedo atthis')]:
        src=Image.open(io.BytesIO(z.read('assets/'+photo+'.jpg'))).convert('RGB')
        tile=ImageOps.fit(src,(224,224),Image.Resampling.BILINEAR)
        index=check_views(tile,latin)
        print(photo,labels[index][0],latin)

    detector=Interpreter(model_content=z.read('assets/detector.tflite'))
    detector.allocate_tensors()
    assert list(detector.get_input_details()[0]['shape'])==[1,300,300,3]
    assert [list(d['shape']) for d in detector.get_output_details()]==[[1,20,4],[1,20],[1,20],[1]]
    for photo,latin in [('common-kingfisher','Alcedo atthis'),('mandarin-water','Aix galericulata'),('honghu-lotus',None)]:
        src=Image.open(io.BytesIO(z.read('assets/'+photo+'.jpg'))).convert('RGB')
        for res in [640,1800]:
            im=src.copy()
            im.thumbnail((res,res))
            scaled=im.resize((300,300),Image.Resampling.BILINEAR)
            detector.set_tensor(detector.get_input_details()[0]['index'],np.asarray(scaled)[None])
            detector.invoke()
            boxes,classes,scores,count=[detector.get_tensor(d['index'])[0] for d in detector.get_output_details()]
            hits=[i for i in range(int(count)) if classes[i]==15 and scores[i]>=.5]
            assert bool(hits)==bool(latin),(photo,hits)
            if not hits:continue
            t,l,b,r=np.clip(boxes[hits[0]],0,1)
            w,h=im.size
            side=min(w,h,round(1.15*max((b-t)*h,(r-l)*w)))
            x=max(0,min(w-side,round((r+l)*w/2-side/2)))
            y=max(0,min(h-side,round((b+t)*h/2-side/2)))
            tile=im.crop((x,y,x+side,y+side)).resize((224,224),Image.Resampling.BILINEAR)
            check_views(tile,latin)
        print('Detector + crop + classifier',photo,latin or 'no bird')
