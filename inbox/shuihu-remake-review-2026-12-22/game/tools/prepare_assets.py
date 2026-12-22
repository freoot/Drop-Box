import sys, os, glob
from PIL import Image
SRC = sys.argv[1]
OUT = sys.argv[2]

def ensure(p): os.makedirs(p, exist_ok=True)

# 1. backgrounds
for name, dst in [('liangshan-city-painted.png','city.jpg'),('liangshan-battlefield-painted.png','battlefield.jpg'),
                  ('liangshan-journey-map.png','journey.jpg'),('tavern-interior.png','tavern.jpg')]:
    im = Image.open(os.path.join(SRC,'assets',name)).convert('RGB')
    if im.width > 1920:
        im = im.resize((1920, round(im.height*1920/im.width)), Image.LANCZOS)
    im.save(os.path.join(OUT,'assets/bg',dst), quality=88, optimize=True, progressive=True)
    print('bg', dst, im.size, round(os.path.getsize(os.path.join(OUT,'assets/bg',dst))/1024), 'KB')

# 2. Q sheets + portraits for 12 featured heroes
Q = {'songjiang':'001','wuyong':'003','gongsunsheng':'004','linchong':'006','huarong':'009','luzhishen':'013',
     'wusong':'014','likui':'022','zhangshun':'030','yanqing':'036','zhuwu':'037','husanniang':'059'}
for key, rank in Q.items():
    im = Image.open(os.path.join(SRC,'assets/q',f'{key}-sheet.png')).convert('RGBA')
    im.save(os.path.join(OUT,'assets/q',f'{key}-sheet.webp'), quality=90, method=4)
    p = Image.open(os.path.join(SRC,'assets/q',f'{key}-portrait.png')).convert('RGBA').resize((512,512), Image.LANCZOS)
    p.save(os.path.join(OUT,'assets/q',f'{key}.webp'), quality=88, method=4)
    print('q', key, round(os.path.getsize(os.path.join(OUT,'assets/q',f'{key}-sheet.webp'))/1024), 'KB sheet')

# 3. 108 hero thumbs from CHAR-108
cnt=0
for f in sorted(glob.glob(os.path.join(SRC,'assets/releases/CHAR-108/portraits/hero-*-portrait.png'))):
    hid = os.path.basename(f).replace('-portrait.png','')
    im = Image.open(f).convert('RGBA').resize((224,224), Image.LANCZOS)
    im.save(os.path.join(OUT,'assets/heroes',f'{hid}.webp'), quality=82, method=4)
    cnt+=1
print('hero thumbs', cnt)

# 4. enemies / boss
for key in ['enemy-vanguard','enemy-archer','enemy-strategist','boss-gao-qiu']:
    im = Image.open(os.path.join(SRC,'assets/portraits',f'{key}.png')).convert('RGBA').resize((512,512), Image.LANCZOS)
    im.save(os.path.join(OUT,'assets/portraits',f'{key}.webp'), quality=88, method=4)
    print('enemy', key, round(os.path.getsize(os.path.join(OUT,'assets/portraits',f'{key}.webp'))/1024),'KB')
