# 빠른 시작 가이드

이 문서는 Keycloak OIDC/OAuth 2.0 Demo를 최대한 빠르게 실행하는 방법을 설명합니다.

## 1분 안에 시작하기

### WSL 환경에서

```bash
# 1. 모든 서비스 시작
docker-compose up -d

# 2. Keycloak이 준비될 때까지 대기 (약 30초)
sleep 30

# 3. Keycloak 설정 (Realm, Client, 사용자 생성)
bash setup-keycloak.sh

# 4. 브라우저에서 접속
# http://localhost:3000
```

### 테스트 사용자 정보

- **사용자명**: `testuser`
- **비밀번호**: `test123`

### 접속 URL

- **클라이언트 앱**: http://localhost:3000
- **Keycloak 관리 콘솔**: http://localhost:8080
  - 관리자: `admin` / `admin`

## 다음 단계

1. 브라우저에서 http://localhost:3000 접속
2. "로그인" 버튼 클릭
3. Keycloak 로그인 페이지에서 `testuser` / `test123` 입력
4. 로그인 성공 후 사용자 정보 확인

자세한 내용은 [README.md](./README.md)를 참고하세요.

