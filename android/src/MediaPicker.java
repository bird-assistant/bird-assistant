package cn.yuji.field;

import android.content.*;
import android.net.Uri;
import android.provider.MediaStore;

/** Never ask to enumerate the user's library. */
final class MediaPicker {
    private MediaPicker() {}

    static void open(Main host,String mime,int request,boolean localOnly) {
        boolean image="image/*".equals(mime),video="video/*".equals(mime);
        if(image||video){
            // Try the photo picker action directly, including on systems where it was
            // backported. Package visibility must not turn a valid handler into a miss.
            if(launch(host,new Intent(MediaStore.ACTION_PICK_IMAGES).setType(mime),request,localOnly))return;
            // OEM galleries differ on whether the collection URI is required.
            Uri collection=image?MediaStore.Images.Media.EXTERNAL_CONTENT_URI:MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
            if(launch(host,new Intent(Intent.ACTION_PICK).setDataAndType(collection,mime),request,localOnly))return;
            if(launch(host,new Intent(Intent.ACTION_PICK).setType(mime),request,localOnly))return;
        }
        // Audio and devices without any gallery can still use a document provider.
        Intent open=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime);
        if(!launch(host,open,request,localOnly)){
            Intent get=new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime);
            if(!launch(host,get,request,localOnly))throw new ActivityNotFoundException();
        }
    }

    static void multiple(Main host,int request){
        for(String action:new String[]{Intent.ACTION_OPEN_DOCUMENT,Intent.ACTION_GET_CONTENT}){
            Intent i=new Intent(action).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("image/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
            if(launch(host,i,request,false))return;
        }
        throw new ActivityNotFoundException();
    }

    private static boolean launch(Main host,Intent intent,int request,boolean localOnly){
        if(localOnly)intent.putExtra(Intent.EXTRA_LOCAL_ONLY,true);
        // On Android 9 a missing activity can throw AND post RESULT_CANCELED.
        // The queued cancellation must never consume the next gallery's result.
        int token=host.pickerRequest.begin(request);
        try{
            host.startActivityForResult(intent,token);
            return true;
        }catch(ActivityNotFoundException|SecurityException|IllegalArgumentException ignored){
            host.pickerRequest.failed(token);
            return false;
        }
    }

    // A small number of system galleries return even a single item as ClipData.
    // Never treat cancellation as permission to launch a second picker.
    static Uri result(Intent intent){
        if(intent==null)return null;
        Uri uri=intent.getData();
        if(uri==null){
            ClipData items=intent.getClipData();
            if(items!=null&&items.getItemCount()==1)uri=items.getItemAt(0).getUri();
        }
        return MediaReview.valid(uri)?uri:null;
    }
}
