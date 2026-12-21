# 지역별 보도 지도에 쓰는 시도 경계(site/korea-map.js)를 만듭니다. 사이트가 돌 때는 필요 없고, 지도를 다시 그릴 때만 씁니다.
#
# 경계 자료: Natural Earth 1:10m Admin 1 (공공 자료, 출처 표시 없이 쓸 수 있음)
#   https://github.com/nvkelso/natural-earth-vector  →  geojson/ne_10m_admin_1_states_provinces.geojson
# 쓰는 법: pip install shapely  →  python3 tools/make_map.py <위 geojson 경로>
#
# 손본 점
# - 광주와 전남은 '전남광주' 하나로 합칩니다.
# - Natural Earth가 경기도로 잘못 넣은 강화도·석모도·교동도·영흥도·덕적도를 인천으로 옮기고, 백령도처럼 멀리 떨어진 섬은 뺍니다.
# - 아주 작은 섬은 화면에서 점보다 작아 뺍니다.
# - 울릉도와 독도는 오른쪽 위 작은 상자에 옮겨 그립니다. 독도는 자료에 없어 실제 좌표에 점으로 그립니다.
import json, math, sys
from shapely.geometry import shape, Polygon, MultiPolygon, Point
from shapely.ops import unary_union
from shapely import affinity

SRC = sys.argv[1]
OUT = __file__.replace('tools/make_map.py', 'site/korea-map.js')

LON0, LAT0, K = 125.95, 38.66, 84.0          # 왼쪽 위 기준점과 1도당 크기(px)
COS = math.cos(math.radians(36.2))
proj = lambda lon, lat: ((lon - LON0) * COS * K, (LAT0 - lat) * K)

CODE = {'KR-11': '서울', 'KR-26': '부산', 'KR-27': '대구', 'KR-28': '인천', 'KR-29': '전남광주', 'KR-30': '대전', 'KR-31': '울산', 'KR-50': '세종',
        'KR-41': '경기', 'KR-42': '강원', 'KR-43': '충북', 'KR-44': '충남', 'KR-45': '전북', 'KR-46': '전남광주', 'KR-47': '경북', 'KR-48': '경남', 'KR-49': '제주'}

parts = {}
for f in json.load(open(SRC, encoding='utf-8'))['features']:
    code = f['properties'].get('iso_3166_2')
    if code not in CODE: continue
    for g in getattr(shape(f['geometry']), 'geoms', [shape(f['geometry'])]):
        c, name = g.centroid, CODE[code]
        if c.x < 125.85: continue                                            # 백령도·연평도·가거도처럼 멀리 떨어진 섬
        if name == '경기' and c.x < 126.55 and g.area < 0.05: name = '인천'   # 강화도 등 인천 섬
        if name == '경북' and c.x > 130: continue                            # 울릉도는 따로 그립니다
        parts.setdefault(name, []).append(g)

def to_px(g):
    return affinity.affine_transform(g, [COS * K, 0, 0, -K, -LON0 * COS * K, LAT0 * K])

def path(g, tol=0.45, min_area=5.0):
    out = []
    for p in getattr(g, 'geoms', [g]):
        if p.area < min_area: continue
        p = p.simplify(tol, preserve_topology=True)
        for ring in [p.exterior] + list(p.interiors):
            pts = list(ring.coords)[:-1]
            out.append('M' + 'L'.join('%.1f %.1f' % (x, y) for x, y in pts).replace('.0 ', ' ').replace('.0L', 'L') + 'Z')
    return ''.join(out)

# 이름표 자리(px). 넓은 시도는 안쪽에, 작은 시는 바다 쪽으로 빼서 선으로 잇습니다(L 왼쪽, R 오른쪽, 숫자는 이름표 높이)
INSIDE = {'경기': (93, 129), '강원': (166, 80), '충북': (136, 163), '충남': (56, 160), '전북': (78, 247), '전남광주': (60, 330),
          '경북': (188, 190), '경남': (166, 287), '제주': (52, 406)}
OUTSIDE = {'서울': ('L', 66), '인천': ('L', 108), '세종': ('L', 196), '대전': ('L', 226), '대구': ('R', 230), '울산': ('R', 262), '부산': ('R', 296)}
JEJU_UP = 24                                                                 # 제주를 이만큼 올려 빈 바다를 줄입니다

regions = {}
for name, gs in parts.items():
    u = to_px(unary_union(gs).buffer(0.0008).buffer(-0.0008))             # 광주·전남처럼 붙은 조각을 이음매 없이 합칩니다
    if name == '제주': u = affinity.translate(u, 0, -JEJU_UP)
    main = max(getattr(u, 'geoms', [u]), key=lambda q: q.area)
    r = {'d': path(u)}
    if name in INSIDE:
        x, y = INSIDE[name]
        if not u.buffer(2).contains(Point(x, y)): print('이름표가 시도 밖에 있습니다:', name, (x, y))
        r['label'] = [x, y]
    else:
        q = Point(*proj(126.70, 37.47)) if name == '인천' else main.centroid if name == '서울' else main.representative_point()   # 인천은 강화도가 아니라 시내를 가리킵니다
        side, y = OUTSIDE[name]
        r['call'] = [side, y, round(q.x, 1), round(q.y, 1)]
    regions[name] = r

# 울릉도·독도: 실제 모양을 그대로 두고 자리만 오른쪽 위 상자로 옮깁니다
ul = [g for f in json.load(open(SRC, encoding='utf-8'))['features'] if f['properties'].get('iso_3166_2') == 'KR-47'
      for g in getattr(shape(f['geometry']), 'geoms', [shape(f['geometry'])]) if g.centroid.x > 130][0]
ulx, uly = proj(ul.centroid.x, ul.centroid.y)
dox, doy = proj(131.8647, 37.2417)
box = [226, 4, 292, 54]                                                      # 상자 자리(px)
gx, gy = box[0] + 20 - ulx, box[1] + 20 - uly                               # 울릉도를 상자 왼쪽에 놓습니다
dk = (box[0] + 50, box[1] + 20 + (doy - uly) * 0.4)                          # 독도는 거리를 줄여 같은 상자 오른쪽에
ul_px = affinity.scale(affinity.translate(to_px(ul), gx, gy), 2.4, 2.4, origin=(box[0] + 20, box[1] + 20))   # 상자 안에서는 2.4배로 키웁니다
regions['경북']['islands'] = {'d': path(ul_px, 0.3, 0.5), 'dokdo': [round(dk[0], 1), round(dk[1], 1)], 'box': box}

json_out = json.dumps({'box': [-62, -2, 378, round(proj(0, 33.15)[1] - JEJU_UP + 6)], 'regions': regions}, ensure_ascii=False, separators=(',', ':'))
open(OUT, 'w', encoding='utf-8').write('// tools/make_map.py가 만든 파일입니다. 직접 고치지 마세요. 경계: Natural Earth(공공 자료)\nconst KOREA = ' + json_out + ';\n')
print(OUT, len(json_out), 'bytes', {k: len(v['d']) for k, v in regions.items()})
