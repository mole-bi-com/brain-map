# 공부 노트

https://mole-bi-com.github.io/brain-map/

뇌, LLM, 로봇을 공부하며 정리한 노트와 3D 해부학 뷰어, 영상을 모은 개인 학습 사이트다. 내레이션은 AI 합성 음성(Supertonic 3)이다.

## 고치는 법

| 무엇 | 어디를 고치나 |
|---|---|
| 영상 페이지(`brain.html`, `neuralink.html`) | 직접 |
| 노트, 첫 화면, 주제별 목차, 출처, `site.css` | 원본 작업 폴더의 노트 도구로 다시 만든다. `notes/`와 `img/notes/`는 직접 고치지 않는다 |
| 뷰어, 영상 | 원본 작업 폴더를 고친 뒤 `python3 tools/build.py`. `viewer/`와 `videos/`는 직접 고치지 않는다 |

시험: `node tests/brain.mjs`, `node tests/body.mjs`, `node tests/pages.mjs`, `node tests/notes.mjs`. 올라간 사이트는 `SITE=https://mole-bi-com.github.io/brain-map/`를 앞에 붙인다.
`main`에 올리면 GitHub Pages가 사이트를 바꾼다. 파일 하나는 100MB를 넘을 수 없다.

원본 작업 폴더와 학습노트는 이 저장소에 없다. 노트는 책의 그림, 옮긴 문장, 개인적인 내용을 뺀 공개용만 넣는다.

## 사용 조건

자료마다 다르다. [출처와 사용 조건](credits.html)을 본다. `viewer/models/zanatomy`와 `viewer/data/ours_body.json`은 CC BY-SA 4.0, HRA와 MASSP 자료는 CC BY 4.0, three.js는 MIT다. 저장소 전체에 적용되는 라이선스는 없다.
