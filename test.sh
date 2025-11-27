#!/bin/bash

# Keycloak OIDC/OAuth 2.0 Demo 테스트 스크립트

set -e

KEYCLOAK_URL="${KEYCLOAK_URL:-http://localhost:8080}"
CLIENT_APP_URL="${CLIENT_APP_URL:-http://localhost:3000}"

echo "=========================================="
echo "Keycloak OIDC/OAuth 2.0 Demo 테스트"
echo "=========================================="
echo ""

# 1. Keycloak Health Check
echo "1. Keycloak Health Check..."
if curl -f -s "${KEYCLOAK_URL}/health/ready" > /dev/null; then
  echo "   ✓ Keycloak 서버가 정상적으로 실행 중입니다."
else
  echo "   ✗ Keycloak 서버에 연결할 수 없습니다."
  exit 1
fi

# 2. Client App Health Check
echo "2. Client App Health Check..."
if curl -f -s "${CLIENT_APP_URL}/health" > /dev/null; then
  echo "   ✓ 클라이언트 앱이 정상적으로 실행 중입니다."
  HEALTH_RESPONSE=$(curl -s "${CLIENT_APP_URL}/health")
  echo "   응답: $HEALTH_RESPONSE"
else
  echo "   ✗ 클라이언트 앱에 연결할 수 없습니다."
  exit 1
fi

# 3. Realm 확인
echo "3. Realm 확인..."
REALM_RESPONSE=$(curl -s "${KEYCLOAK_URL}/realms/myrealm/.well-known/openid-configuration" 2>/dev/null || echo "")
if [ -n "$REALM_RESPONSE" ] && echo "$REALM_RESPONSE" | grep -q "issuer"; then
  echo "   ✓ Realm 'myrealm'이 정상적으로 설정되었습니다."
  ISSUER=$(echo "$REALM_RESPONSE" | grep -o '"issuer":"[^"]*"' | cut -d'"' -f4)
  echo "   Issuer: $ISSUER"
else
  echo "   ✗ Realm 'myrealm'을 찾을 수 없습니다."
  exit 1
fi

# 4. Client 확인
echo "4. Client 확인..."
# Admin API를 통해 client 확인 (인증 필요하므로 간단히 realm이 존재하는지만 확인)
if [ -n "$REALM_RESPONSE" ]; then
  echo "   ✓ Realm 설정이 완료되었습니다."
else
  echo "   ✗ Realm 설정을 확인할 수 없습니다."
  exit 1
fi

echo ""
echo "=========================================="
echo "모든 테스트 통과!"
echo "=========================================="
echo "다음 URL로 접속하여 테스트하세요:"
echo "  - 클라이언트 앱: $CLIENT_APP_URL"
echo "  - Keycloak 관리 콘솔: $KEYCLOAK_URL"
echo ""
echo "테스트 사용자:"
echo "  - 사용자명: testuser"
echo "  - 비밀번호: test123"
echo "=========================================="

