package cn.yuji.field;

/** Geometry is independent of Android so rotation and crops can be tested on a JVM. */
final class Optics {
    static float clamp(float value,float min,float max){
        return Math.max(min,Math.min(value,max));
    }
    static int relative(int sensor,int display){
        return (sensor-display+360)%360;
    }
    // Keep Camera2 facing constants out of this host-tested geometry class.
    static int facingRotation(int sensor,int display,boolean front){
        return relative(sensor,front?-display:display);
    }
    // Prefer a rear lens. For webcam-only hosts prefer external to front.
    static int lensGroup(boolean rear,boolean external,int jpeg,int preview){
        return jpeg<1||preview<1?-1:rear?0:external?1:2;
    }
    // Map a touch on a fitted rear preview back into the active sensor rectangle.
    // Camera2 zoomRatio already reports post-zoom coordinates, so use crop=1 there.
    static int[] meter(float x,float y,int rotation,int left,int top,int width,int height,
                       float aspect,float crop){
        float u=x,v=y;
        switch(rotation){
            case 90:u=y;v=1-x;break;
            case 180:u=1-x;v=1-y;break;
            case 270:u=1-y;v=x;break;
        }
        float w=Math.min(width,height*aspect)/crop,h=Math.min(height,width/aspect)/crop;
        int size=Math.max(1,Math.round(Math.min(w,h)*.115f));
        int l=Math.round(left+width*.5f+(u-.5f)*w-size*.5f);
        int t=Math.round(top+height*.5f+(v-.5f)*h-size*.5f);
        int[] bounds=crop(left,top,width,height,crop);
        return new int[]{Math.max(bounds[0],Math.min(bounds[2]-size,l)),
                         Math.max(bounds[1],Math.min(bounds[3]-size,t)),size};
    }
    static int[] crop(int left,int top,int width,int height,float zoom){
        int dx=(int)((width-width/zoom)*.5f),dy=(int)((height-height/zoom)*.5f);
        return new int[]{left+dx,top+dy,left+width-dx,top+height-dy};
    }
    static double previewCost(int w,int h,int jpegW,int jpegH){
        return Math.abs(Math.log((double)w*jpegH/h/jpegW))*25+
               Math.abs(Math.log((double)w*h/(1280*960)));
    }
}
