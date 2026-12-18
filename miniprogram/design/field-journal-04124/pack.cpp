#include <vector>
#include <cstdio>
#include <cassert>
#include <algorithm>
#include <string>
#include <zlib.h>
using namespace std;
using byte_t=unsigned char;
using Buf=vector<byte_t>;
struct Col {byte_t r,g,b,a;};
struct Palette{unsigned n;Col cols[256];};
extern "C" {
void* liq_attr_create();
void* liq_image_create_rgba(void*,const void*,int,int,double);
int liq_set_max_colors(void*,int);
int liq_set_speed(void*,int);
int liq_image_quantize(void*,void*,void**);
int liq_set_dithering_level(void*,float);
int liq_write_remapped_image(void*,void*,void*,size_t);
const Palette* liq_get_palette(void*);
}
void be(Buf& b,unsigned x){for(int i=24;i>=0;i-=8)b.push_back(x>>i);}
void chunk(Buf& png,const string& tag,const Buf& data){
 be(png,data.size());size_t i=png.size();
 png.insert(png.end(),tag.begin(),tag.end());png.insert(png.end(),data.begin(),data.end());be(png,crc32(0,&png[i],4+data.size()));
}
int main(int argc,char** argv){
 assert(argc==5);
 int w=atoi(argv[1]),h=atoi(argv[2]),n=atoi(argv[3]);
 Buf raw(w*h*4),index(w*h);assert(fread(raw.data(),1,raw.size(),stdin)==raw.size());
 auto attr=liq_attr_create();liq_set_speed(attr,4);liq_set_max_colors(attr,n);
 auto img=liq_image_create_rgba(attr,raw.data(),w,h,0);
 void* res=nullptr;assert(liq_image_quantize(img,attr,&res)==0);liq_set_dithering_level(res,0);
 assert(liq_write_remapped_image(res,img,index.data(),index.size())==0);
 auto pal=liq_get_palette(res);Buf colors,alpha;
 for(unsigned i=0;i<pal->n;i++){
  auto c=pal->cols[i];colors.insert(colors.end(),{c.r,c.g,c.b});alpha.push_back(c.a);
 }
 Buf png{137,80,78,71,13,10,26,10},ihdr;
 be(ihdr,w);be(ihdr,h);ihdr.insert(ihdr.end(),{8,3,0,0,0});chunk(png,"IHDR",ihdr);chunk(png,"PLTE",colors);chunk(png,"tRNS",alpha);
 Buf rows;for(int i=0;i<h;i++){rows.push_back(0);rows.insert(rows.end(),index.begin()+i*w,index.begin()+(i+1)*w);}
 uLongf size=compressBound(rows.size());Buf z(size);assert(compress2(z.data(),&size,rows.data(),rows.size(),9)==0);z.resize(size);chunk(png,"IDAT",z);chunk(png,"IEND",{});
 auto f=fopen(argv[4],"wb");assert(f);fwrite(png.data(),1,png.size(),f);fclose(f);
}
