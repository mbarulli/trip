# python3 unpack.py source.bin "six word passphrase" target_dir
import sys,hashlib,io,tarfile
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
b=open(sys.argv[1],'rb').read(); p=' '.join(sys.argv[2].lower().replace('-',' ').split())
k=hashlib.pbkdf2_hmac('sha256',p.encode(),b[4:20],600000,32)
tarfile.open(fileobj=io.BytesIO(AESGCM(k).decrypt(b[20:32],b[32:],None))).extractall(sys.argv[3],filter='data')
