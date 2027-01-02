# 공부 노트

https://mole-bi-com.github.io/brain-map/

뇌, LLM, 로봇을 공부하며 정리한 노트와 3D 해부학 뷰어, 영상을 모은 개인 학습 사이트다. 내레이션은 AI 합성 음성이다.

## 고치는 법

| 무엇 | 어디를 고치나 |
|---|---|
| 영상 페이지(`brain.html`, `neuralink.html`) | 직접 |
| 노트, 첫 화면, 주제별 목차, 출처, `site.css` | 원본 작업 폴더의 노트 도구로 다시 만든다. `notes/`와 `img/notes/`는 직접 고치지 않는다 |
| 뷰어 | 원본 작업 폴더를 고친 뒤 `python3 tools/build.py`. `viewer/`는 직접 고치지 않는다 |
| 영상 | 아래 "영상을 올리는 순서" |

시험: `node tests/brain.mjs`, `node tests/body.mjs`, `node tests/pages.mjs`, `node tests/notes.mjs`. 올라간 사이트는 `SITE=https://mole-bi-com.github.io/brain-map/`를 앞에 붙인다.
`main`에 올리면 GitHub Pages가 사이트를 바꾼다. 파일 하나는 100MB를 넘을 수 없다.

## 영상을 올리는 순서

영상 파일은 이 저장소에 넣지 않는다. 유튜브에 먼저 올리고 여기에는 링크만 적는다.

1. 영상을 완성해 공부자료에 정리한다.
2. 만든 사람이 보고 유튜브에 올리기로 정한다. 유튜브는 올린 뒤 같은 주소에서 영상을 바꿀 수 없으니, 어느 판을 올릴지 먼저 정한다.
3. 유튜브에 올린다.
4. `videos/youtube.txt`에 한 줄 적는다: `이름 | 유튜브 주소 | 길이 | 들어갈 절`. 노트에 붙는 영상은 이것으로 끝난다.
5. `brain.html`과 `neuralink.html`의 영상이면 `python3 tools/build.py videos`로 대표 그림과 장면 목차를 맞춘다. 줄이 있는 영상만 바뀐다.
6. 시험을 통과하면 `main`에 올린다.

앞의 두 페이지에 새 영상 칸을 더할 때는 `tools/build.py`의 `VIDEOS`에도 한 줄 적고, `<video>`에 `src`를 쓰지 않는다.

지금 `videos/`에 있는 일곱 파일은 유튜브 줄이 생길 때까지 쓴다. 줄이 없거나 주소가 잘못되면 파일로 나온다. `videos/SHA256SUMS`에 없는 영상 파일이 있거나 일곱 파일이 바뀌면 `tests/pages.mjs`가 실패한다.

원본 작업 폴더와 학습노트는 이 저장소에 없다. 노트는 책의 그림, 옮긴 문장, 개인적인 내용을 뺀 공개용만 넣는다.

## 사용 조건

자료마다 다르다. [출처와 사용 조건](credits.html)을 본다. `viewer/models/zanatomy`와 `viewer/data/ours_body.json`은 CC BY-SA 4.0, HRA와 MASSP 자료는 CC BY 4.0, three.js는 MIT다. 저장소 전체에 적용되는 라이선스는 없다.
