# GitHub Pages 배포

이 앱은 별도 설치나 빌드가 필요 없는 정적 웹 앱입니다.

1. 저장소의 `Settings` → `Pages`로 이동합니다.
2. `Build and deployment`에서 `Source`를 `Deploy from a branch`로 선택합니다.
3. `Branch`는 `main`, 폴더는 `/(root)`로 선택하고 `Save`를 누릅니다.
4. 배포가 끝나면 같은 화면의 `Visit site`로 앱을 엽니다.

접속 주소는 `https://<GitHub 아이디>.github.io/civil-physics/` 형식입니다.

## 업데이트

수정한 파일을 같은 저장소의 `main`에 반영하면 Pages가 다시 배포합니다. 문항·이론 데이터가 바뀌면 해당 `data/` 파일도 함께 올려야 합니다.

학습 기록은 각 방문자의 브라우저에 저장되며 GitHub 저장소로 전송되지 않습니다. 기존 로컬 파일이나 다른 주소에서 사용한 기록은 JSON으로 내보낸 뒤 새 사이트에서 복원하세요.

## 확인

- `index.html`이 저장소 최상위에 있어야 합니다.
- ZIP 파일만 올리면 앱으로 실행되지 않습니다. 압축을 푼 실제 파일·폴더를 올려야 합니다.
- GitHub 웹 업로드는 한 번에 최대 100개 파일을 받으므로, 이미지 630개가 있는 이 앱은 Git 또는 GitHub Desktop으로 전체 폴더를 올리는 것이 편합니다.

[GitHub 공식 Pages 설정 안내](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
