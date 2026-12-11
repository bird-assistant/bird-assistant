import ctypes,ctypes.util,zlib,struct,json,hashlib,io
from pathlib import Path
from PIL import Image
lib=ctypes.CDLL(ctypes.util.find_library('deflate'))
lib.libdeflate_alloc_compressor.argtypes=[ctypes.c_int];lib.libdeflate_alloc_compressor.restype=ctypes.c_void_p
lib.libdeflate_zlib_compress_bound.argtypes=[ctypes.c_void_p,ctypes.c_size_t];lib.libdeflate_zlib_compress_bound.restype=ctypes.c_size_t
lib.libdeflate_zlib_compress.argtypes=[ctypes.c_void_p,ctypes.c_void_p,ctypes.c_size_t,ctypes.c_void_p,ctypes.c_size_t];lib.libdeflate_zlib_compress.restype=ctypes.c_size_t
lib.libdeflate_free_compressor.argtypes=[ctypes.c_void_p]
compressor=lib.libdeflate_alloc_compressor(12)
def repack(b):
 chunks=[];at=8
 while at<len(b):
  n=struct.unpack('>I',b[at:at+4])[0];tag=b[at+4:at+8];raw=b[at:at+12+n];chunks.append((tag,raw));at+=12+n
 packed=b''.join(v[8:-4] for k,v in chunks if k==b'IDAT');unpacked=zlib.decompress(packed);bound=lib.libdeflate_zlib_compress_bound(compressor,len(unpacked));out=ctypes.create_string_buffer(bound);inp=ctypes.create_string_buffer(unpacked);size=lib.libdeflate_zlib_compress(compressor,inp,len(unpacked),out,bound);data=out.raw[:size]
 assert zlib.decompress(data)==unpacked
 rebuilt=b[:8];inserted=False
 for tag,raw in chunks:
  if tag==b'IDAT':
   if not inserted:rebuilt+=struct.pack('>I',len(data))+b'IDAT'+data+struct.pack('>I',zlib.crc32(b'IDAT'+data)&0xffffffff);inserted=True
  else:rebuilt+=raw
 return rebuilt
if __name__ == '__main__':
 import argparse
 parser=argparse.ArgumentParser(description='Repack only PNG IDAT; preserve exact uncompressed rows and metadata chunks.')
 parser.add_argument('source',type=Path);parser.add_argument('output',type=Path)
 args=parser.parse_args();before=args.source.read_bytes();after=repack(before)
 assert Image.open(io.BytesIO(before)).convert('RGBA').tobytes()==Image.open(io.BytesIO(after)).convert('RGBA').tobytes()
 args.output.write_bytes(after if len(after)<len(before) else before)
 lib.libdeflate_free_compressor(compressor)
 print(json.dumps({'sourceBytes':len(before),'outputBytes':args.output.stat().st_size,'pixelsEqual':True,'PNGRowBytesEqual':True}))
