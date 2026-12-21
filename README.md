# 보도 모아보기

키워드별 언론 보도와 기관 보도자료를 30분마다 모아 보여 주는 대시보드입니다.

## 자주 바꾸는 것
- **키워드:** `config/keywords.txt` (저장하면 새 키워드를 모아 바로 배포합니다)
- **제목, 우리 기관 낱말, 보관 기간:** `config/settings.json`
- **보도자료를 모을 기관:** `config/sources.json` (`use`를 `false`로 하면 끕니다)
- **숨길 기사, 중요도 직접 정하기:** `config/overrides.txt`

`permit`은 그 누리집 담당 부서에서 자동 수집을 허락받았을 때만 `true`로 바꿉니다. 그 밖에는 robots.txt가 막은 곳을 읽지 않습니다.

## 움직이는 방식
1. 30분마다(매시 11분, 41분) Actions가 돕니다. GitHub가 붐비면 몇 분에서 몇 시간 늦게 돌기도 합니다.
   - 코드를 고쳐 `main`에 올리거나 Actions 탭의 [Run workflow]를 눌러도 바로 돕니다.
2. `src/collect.js`가 새 보도를 모아 `data` 가지에 저장합니다. 원문은 저장하지 않습니다.
3. `src/build.js`가 화면을 만들고 GitHub Pages에 올립니다.

## 비밀값 (Settings > Secrets and variables > Actions)
`NAVER_ID`, `NAVER_SECRET`, 선택으로 `GEMINI_KEY`(AI 요약)

## 지역 지도
- 시도 경계는 [Natural Earth](https://www.naturalearthdata.com/) 1:10m 자료(공공 자료, 출처 표시 없이 쓸 수 있음)로 그렸습니다. 독도는 자료에 없어 실제 좌표에 점으로 넣었습니다.
- `site/korea-map.js`는 `tools/make_map.py`가 만든 파일입니다. 이름표 자리를 바꾸려면 그 파일 위쪽의 `INSIDE`, `OUTSIDE` 값을 고치고 다시 만드세요(방법은 파일 첫머리에 있습니다).
