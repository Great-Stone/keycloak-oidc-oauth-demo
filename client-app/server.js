const express = require('express');
const session = require('express-session');
const { Issuer, custom } = require('openid-client');
const dns = require('dns');
require('dotenv').config();

// Docker 컨테이너 내부에서 localhost를 keycloak으로 리다이렉트하기 위해 DNS 설정
// IPv6을 비활성화하고 IPv4만 사용하도록 설정
dns.setDefaultResultOrder('ipv4first');

// openid-client의 HTTP 클라이언트를 커스터마이징하여 localhost를 keycloak으로 리다이렉트
const http = require('http');
const https = require('https');
const originalHttpRequest = http.request;
const originalHttpsRequest = https.request;

// HTTP 요청을 가로채서 localhost를 keycloak으로 변경
function interceptRequest(originalRequest, protocol) {
  return function(options, callback) {
    if (typeof options === 'string') {
      options = new URL(options);
    }
    if (options.hostname === 'localhost' || options.hostname === '127.0.0.1' || options.hostname === '::1') {
      if (options.port === '8080' || options.port === 8080) {
        options.hostname = 'keycloak';
        console.log(`Intercepted ${protocol} request: redirecting localhost:8080 to keycloak:8080`);
      }
    }
    return originalRequest.call(this, options, callback);
  };
}

http.request = interceptRequest(originalHttpRequest, 'http');
https.request = interceptRequest(originalHttpsRequest, 'https');

const app = express();
const PORT = process.env.PORT || 3000;

// Keycloak 설정
const KEYCLOAK_URL = process.env.KEYCLOAK_URL || 'http://localhost:8080';
const KEYCLOAK_REALM = process.env.KEYCLOAK_REALM || 'myrealm';
const KEYCLOAK_CLIENT_ID = process.env.KEYCLOAK_CLIENT_ID || 'myapp';
const KEYCLOAK_CLIENT_SECRET = process.env.KEYCLOAK_CLIENT_SECRET; // Optional for public client

// Session 설정
app.use(session({
  secret: process.env.SESSION_SECRET || 'your-secret-key-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false, // HTTPS 사용 시 true로 변경
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000 // 24시간
  }
}));

// 정적 파일 및 JSON 파싱
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// OIDC Client 초기화
let client;
let keycloakIssuer;

async function initializeKeycloak(retries = 30, delay = 2000) {
  // KEYCLOAK_URL이 localhost를 포함하는 경우 keycloak으로 변경
  const issuerUrl = `${KEYCLOAK_URL}/realms/${KEYCLOAK_REALM}`.replace(/https?:\/\/(localhost|127\.0\.0\.1|\[::1\]):8080/, KEYCLOAK_URL);
  
  for (let i = 0; i < retries; i++) {
    try {
      console.log(`Discovering Keycloak issuer (attempt ${i + 1}/${retries}): ${issuerUrl}`);
      
      keycloakIssuer = await Issuer.discover(issuerUrl);
      console.log('Keycloak issuer discovered:', keycloakIssuer.issuer);

      // Docker 컨테이너 내부에서는 localhost 대신 서비스 이름을 사용해야 함
      // Keycloak이 반환한 issuer URL이 localhost인 경우, 내부 네트워크 주소로 변경
      if (keycloakIssuer.metadata) {
        // 모든 엔드포인트 URL에서 localhost를 KEYCLOAK_URL로 변경
        const endpointKeys = ['token_endpoint', 'authorization_endpoint', 'userinfo_endpoint', 'end_session_endpoint', 'jwks_uri'];
        endpointKeys.forEach(key => {
          if (keycloakIssuer.metadata[key]) {
            const originalUrl = keycloakIssuer.metadata[key];
            // localhost, 127.0.0.1, [::1] 등을 KEYCLOAK_URL로 변경
            // 정규식으로 http:// 또는 https:// 다음의 localhost:8080, 127.0.0.1:8080, [::1]:8080을 KEYCLOAK_URL로 교체
            let updatedUrl = originalUrl;
            if (originalUrl.includes('localhost:8080')) {
              updatedUrl = originalUrl.replace('http://localhost:8080', KEYCLOAK_URL).replace('https://localhost:8080', KEYCLOAK_URL);
            } else if (originalUrl.includes('127.0.0.1:8080')) {
              updatedUrl = originalUrl.replace('http://127.0.0.1:8080', KEYCLOAK_URL).replace('https://127.0.0.1:8080', KEYCLOAK_URL);
            } else if (originalUrl.includes('[::1]:8080')) {
              updatedUrl = originalUrl.replace('http://[::1]:8080', KEYCLOAK_URL).replace('https://[::1]:8080', KEYCLOAK_URL);
            }
            if (updatedUrl !== originalUrl) {
              keycloakIssuer.metadata[key] = updatedUrl;
              console.log(`${key} updated: ${originalUrl} -> ${updatedUrl}`);
            }
          }
        });
      }

      // Public client인 경우 client_secret을 전달하지 않음
      const clientConfig = {
        client_id: KEYCLOAK_CLIENT_ID,
        redirect_uris: [`http://localhost:${PORT}/auth/callback`],
        response_types: ['code']
      };
      
      // Confidential client인 경우에만 client_secret 추가
      if (KEYCLOAK_CLIENT_SECRET) {
        clientConfig.client_secret = KEYCLOAK_CLIENT_SECRET;
        clientConfig.token_endpoint_auth_method = 'client_secret_basic';
      } else {
        // Public client는 토큰 엔드포인트 인증 방법을 'none'으로 설정
        clientConfig.token_endpoint_auth_method = 'none';
      }
      
      client = new keycloakIssuer.Client(clientConfig);
      
      // Public client인 경우 메타데이터에서 token_endpoint_auth_method를 강제로 'none'으로 설정
      if (!KEYCLOAK_CLIENT_SECRET && client.metadata) {
        client.metadata.token_endpoint_auth_method = 'none';
      }
      
      // 클라이언트의 모든 엔드포인트도 내부 네트워크 주소로 업데이트
      if (client.metadata) {
        const endpointKeys = ['token_endpoint', 'authorization_endpoint', 'userinfo_endpoint', 'end_session_endpoint', 'jwks_uri'];
        endpointKeys.forEach(key => {
          if (client.metadata[key]) {
            const originalUrl = client.metadata[key];
            // localhost, 127.0.0.1, [::1] 등을 KEYCLOAK_URL로 변경
            let updatedUrl = originalUrl;
            if (originalUrl.includes('localhost:8080')) {
              updatedUrl = originalUrl.replace('http://localhost:8080', KEYCLOAK_URL).replace('https://localhost:8080', KEYCLOAK_URL);
            } else if (originalUrl.includes('127.0.0.1:8080')) {
              updatedUrl = originalUrl.replace('http://127.0.0.1:8080', KEYCLOAK_URL).replace('https://127.0.0.1:8080', KEYCLOAK_URL);
            } else if (originalUrl.includes('[::1]:8080')) {
              updatedUrl = originalUrl.replace('http://[::1]:8080', KEYCLOAK_URL).replace('https://[::1]:8080', KEYCLOAK_URL);
            }
            if (updatedUrl !== originalUrl) {
              client.metadata[key] = updatedUrl;
              console.log(`Client ${key} updated: ${originalUrl} -> ${updatedUrl}`);
            }
          }
        });
      }
      
      // 클라이언트가 내부적으로 사용하는 issuer의 메타데이터도 업데이트
      // openid-client는 클라이언트 생성 시 issuer 메타데이터를 참조하므로, issuer 메타데이터도 업데이트해야 함
      if (client.issuer && client.issuer.metadata) {
        const endpointKeys = ['token_endpoint', 'authorization_endpoint', 'userinfo_endpoint', 'end_session_endpoint', 'jwks_uri'];
        endpointKeys.forEach(key => {
          if (client.issuer.metadata[key]) {
            const originalUrl = client.issuer.metadata[key];
            let updatedUrl = originalUrl;
            if (originalUrl.includes('localhost:8080')) {
              updatedUrl = originalUrl.replace('http://localhost:8080', KEYCLOAK_URL).replace('https://localhost:8080', KEYCLOAK_URL);
            } else if (originalUrl.includes('127.0.0.1:8080')) {
              updatedUrl = originalUrl.replace('http://127.0.0.1:8080', KEYCLOAK_URL).replace('https://127.0.0.1:8080', KEYCLOAK_URL);
            } else if (originalUrl.includes('[::1]:8080')) {
              updatedUrl = originalUrl.replace('http://[::1]:8080', KEYCLOAK_URL).replace('https://[::1]:8080', KEYCLOAK_URL);
            }
            if (updatedUrl !== originalUrl) {
              client.issuer.metadata[key] = updatedUrl;
              console.log(`Issuer ${key} updated: ${originalUrl} -> ${updatedUrl}`);
            }
          }
        });
      }

      console.log('OIDC Client initialized successfully');
      console.log('Token endpoint auth method:', client.metadata?.token_endpoint_auth_method || 'not set');
      return;
    } catch (error) {
      if (i === retries - 1) {
        console.error('Failed to initialize Keycloak after', retries, 'attempts:', error.message);
        console.error('Please ensure Keycloak is running and the realm is created.');
        process.exit(1);
      }
      console.log(`Keycloak not ready yet, retrying in ${delay/1000} seconds...`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

// 홈 페이지
app.get('/', (req, res) => {
  if (req.session.user) {
    res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Keycloak OIDC Demo - Home</title>
        <style>
          body { font-family: Arial, sans-serif; max-width: 800px; margin: 50px auto; padding: 20px; }
          .user-info { background: #f5f5f5; padding: 20px; border-radius: 5px; margin: 20px 0; }
          .button { display: inline-block; padding: 10px 20px; background: #007bff; color: white; text-decoration: none; border-radius: 5px; margin: 10px 5px; }
          .button:hover { background: #0056b3; }
          .logout { background: #dc3545; }
          .logout:hover { background: #c82333; }
          pre { background: #f5f5f5; padding: 15px; border-radius: 5px; overflow-x: auto; }
        </style>
      </head>
      <body>
        <h1>Keycloak OIDC Demo - 로그인 성공!</h1>
        <div class="user-info">
          <h2>사용자 정보</h2>
          <pre>${JSON.stringify(req.session.user, null, 2)}</pre>
        </div>
        <div>
          <a href="/profile" class="button">프로필 보기</a>
          <a href="/logout" class="button logout">로그아웃</a>
        </div>
      </body>
      </html>
    `);
  } else {
    res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Keycloak OIDC Demo</title>
        <style>
          body { font-family: Arial, sans-serif; max-width: 600px; margin: 100px auto; text-align: center; }
          .button { display: inline-block; padding: 15px 30px; background: #007bff; color: white; text-decoration: none; border-radius: 5px; font-size: 18px; }
          .button:hover { background: #0056b3; }
        </style>
      </head>
      <body>
        <h1>Keycloak OIDC Demo</h1>
        <p>OAuth 2.0 / OIDC 인증을 테스트하기 위해 로그인하세요.</p>
        <a href="/login" class="button">로그인</a>
      </body>
      </html>
    `);
  }
});

// 로그인 라우트
app.get('/login', (req, res) => {
  if (!client) {
    return res.status(500).send('Keycloak client not initialized');
  }

  const state = require('crypto').randomBytes(32).toString('hex');
  req.session.authState = state;

  const authUrl = client.authorizationUrl({
    scope: 'openid profile email',
    redirect_uri: `http://localhost:${PORT}/auth/callback`,
    state: state
  });

  console.log('Redirecting to Keycloak:', authUrl);
  res.redirect(authUrl);
});

// 콜백 라우트
app.get('/auth/callback', async (req, res) => {
  try {
    if (!client) {
      return res.status(500).send('Keycloak client not initialized');
    }

    // State 검증 (CSRF 방지)
    if (req.query.state !== req.session.authState) {
      console.error('State mismatch - possible CSRF attack');
      return res.status(403).send('Invalid state parameter');
    }

    // 콜백 처리 전에 클라이언트 메타데이터의 토큰 엔드포인트가 올바른지 확인
    if (client.metadata && client.metadata.token_endpoint) {
      const tokenEndpoint = client.metadata.token_endpoint;
      if (tokenEndpoint.includes('localhost:8080') || tokenEndpoint.includes('127.0.0.1:8080') || tokenEndpoint.includes('[::1]:8080')) {
        let updatedUrl = tokenEndpoint;
        if (tokenEndpoint.includes('localhost:8080')) {
          updatedUrl = tokenEndpoint.replace('http://localhost:8080', KEYCLOAK_URL).replace('https://localhost:8080', KEYCLOAK_URL);
        } else if (tokenEndpoint.includes('127.0.0.1:8080')) {
          updatedUrl = tokenEndpoint.replace('http://127.0.0.1:8080', KEYCLOAK_URL).replace('https://127.0.0.1:8080', KEYCLOAK_URL);
        } else if (tokenEndpoint.includes('[::1]:8080')) {
          updatedUrl = tokenEndpoint.replace('http://[::1]:8080', KEYCLOAK_URL).replace('https://[::1]:8080', KEYCLOAK_URL);
        }
        if (updatedUrl !== tokenEndpoint) {
          client.metadata.token_endpoint = updatedUrl;
          console.log('Token endpoint updated in callback:', updatedUrl);
        }
      }
    }

    const params = client.callbackParams(req);
    const tokenSet = await client.callback(
      `http://localhost:${PORT}/auth/callback`,
      params,
      { state: req.session.authState }
    );

    // ID Token에서 사용자 정보 추출
    const userInfo = tokenSet.claims();
    req.session.user = {
      sub: userInfo.sub,
      preferred_username: userInfo.preferred_username,
      email: userInfo.email,
      name: userInfo.name,
      given_name: userInfo.given_name,
      family_name: userInfo.family_name,
      email_verified: userInfo.email_verified
    };
    req.session.accessToken = tokenSet.access_token;
    req.session.refreshToken = tokenSet.refresh_token;
    req.session.idToken = tokenSet.id_token;

    // State 정리
    delete req.session.authState;

    console.log('Authentication successful for user:', req.session.user.preferred_username);
    res.redirect('/');
  } catch (error) {
    console.error('Authentication error:', error);
    res.status(500).send(`
      <h1>인증 오류</h1>
      <p>${error.message}</p>
      <a href="/">홈으로 돌아가기</a>
    `);
  }
});

// 프로필 라우트
app.get('/profile', (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }

  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>프로필 - Keycloak OIDC Demo</title>
      <style>
        body { font-family: Arial, sans-serif; max-width: 800px; margin: 50px auto; padding: 20px; }
        .profile { background: #f5f5f5; padding: 20px; border-radius: 5px; margin: 20px 0; }
        .token-info { background: #e9ecef; padding: 15px; border-radius: 5px; margin: 10px 0; font-size: 12px; word-break: break-all; }
        .button { display: inline-block; padding: 10px 20px; background: #007bff; color: white; text-decoration: none; border-radius: 5px; margin: 10px 5px; }
        .button:hover { background: #0056b3; }
        pre { background: #fff; padding: 15px; border-radius: 5px; overflow-x: auto; border: 1px solid #ddd; }
      </style>
    </head>
    <body>
      <h1>사용자 프로필</h1>
      <div class="profile">
        <h2>기본 정보</h2>
        <p><strong>사용자 ID:</strong> ${req.session.user.sub}</p>
        <p><strong>사용자명:</strong> ${req.session.user.preferred_username || 'N/A'}</p>
        <p><strong>이메일:</strong> ${req.session.user.email || 'N/A'}</p>
        <p><strong>이름:</strong> ${req.session.user.name || 'N/A'}</p>
        <p><strong>이메일 인증:</strong> ${req.session.user.email_verified ? '예' : '아니오'}</p>
      </div>
      <div class="token-info">
        <h3>ID Token (일부)</h3>
        <pre>${req.session.idToken ? req.session.idToken.substring(0, 100) + '...' : 'N/A'}</pre>
      </div>
      <div>
        <a href="/" class="button">홈으로</a>
        <a href="/logout" class="button" style="background: #dc3545;">로그아웃</a>
      </div>
    </body>
    </html>
  `);
});

// 로그아웃 라우트
app.get('/logout', async (req, res) => {
  try {
    if (req.session.accessToken && client) {
      // Keycloak에서 로그아웃 (선택적)
      try {
        const endSessionUrl = keycloakIssuer.metadata.end_session_endpoint;
        const logoutUrl = `${endSessionUrl}?post_logout_redirect_uri=${encodeURIComponent(`http://localhost:${PORT}/`)}&id_token_hint=${req.session.idToken}`;
        req.session.destroy(() => {
          res.redirect(logoutUrl);
        });
      } catch (error) {
        console.error('Logout error:', error);
        req.session.destroy(() => {
          res.redirect('/');
        });
      }
    } else {
      req.session.destroy(() => {
        res.redirect('/');
      });
    }
  } catch (error) {
    console.error('Logout error:', error);
    req.session.destroy(() => {
      res.redirect('/');
    });
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    keycloak_initialized: !!client,
    timestamp: new Date().toISOString()
  });
});

// 서버 시작
async function startServer() {
  await initializeKeycloak();
  
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n========================================`);
    console.log(`Keycloak OIDC Demo Server`);
    console.log(`========================================`);
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Keycloak URL: ${KEYCLOAK_URL}`);
    console.log(`Realm: ${KEYCLOAK_REALM}`);
    console.log(`Client ID: ${KEYCLOAK_CLIENT_ID}`);
    console.log(`\n애플리케이션 접속: http://localhost:${PORT}`);
    console.log(`========================================\n`);
  });
}

startServer().catch(console.error);

