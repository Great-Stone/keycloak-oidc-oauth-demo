# Keycloak OIDC/OAuth 2.0 Demo

This demo is a complete, executable example for validating OAuth 2.0 / OIDC authentication implementation using Keycloak.

## 📋 Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Flow Diagram](#flow-diagram)
- [Testing](#testing)
- [Troubleshooting](#troubleshooting)

## Overview

This demo includes:

- **Keycloak Server**: Acts as Identity Provider
- **Node.js Express Client App**: OIDC client application
- **Automated Setup**: Automatic creation of Realm, Client, and test user
- **Docker Compose**: Run all services at once

## Demo Screenshots

### Demo Animation

![Demo Animation](screenshots/demo.gif)

The demo animation shows the complete OAuth 2.0 / OIDC authentication flow:

1. **Client App Home Screen**: Initial login page with "Login" button
2. **Keycloak Login Page**: Redirected to Keycloak authentication page
3. **User Authentication**: Entering credentials (testuser / test123)
4. **User Information Display**: After successful login, user information is displayed

### Keycloak Admin Console

Access the Keycloak Admin Console (http://localhost:8080) to verify Realm and Client configurations.

### Client App Home Screen

Before login, the Client App home screen displays a "Login" button.

### Keycloak Login Page

Clicking the "Login" button redirects to the Keycloak login page.

### User Information After Login

After successful login, the following user information is displayed:
- User ID (sub)
- Username (preferred_username)
- Email (email)
- Name (name)
- Email verification status (email_verified)

## Architecture

```mermaid
graph TB
    subgraph "Docker Network"
        KC[Keycloak Server<br/>:8080]
        APP[Client App<br/>:3000]
    end
    
    USER[User<br/>Browser]
    
    USER -->|1. Login Request| APP
    APP -->|2. Auth Request| KC
    KC -->|3. Login Page| USER
    USER -->|4. Credentials| KC
    KC -->|5. Authorization Code| APP
    APP -->|6. Token Exchange| KC
    KC -->|7. Access Token<br/>ID Token| APP
    APP -->|8. User Info| USER
```

## Prerequisites

- **Docker** and **Docker Compose** (WSL Docker environment supported)
- **Bash** (for script execution)
- **curl** (for testing, optional)

### WSL Docker Verification

```bash
# Verify Docker is running properly
docker --version
docker-compose --version

# Check Docker service status (WSL)
sudo service docker status
```

## Quick Start

### 1. Start Full Stack

```bash
# Start all services (Keycloak + Client App)
docker-compose up -d

# Check logs
docker-compose logs -f
```

### 2. Keycloak Setup

Wait for Keycloak to fully start (approximately 30-60 seconds), then run the setup script:

**WSL/Linux Environment:**
```bash
# Grant execute permission to script
chmod +x setup-keycloak.sh

# Run Keycloak setup
./setup-keycloak.sh
```

**Windows PowerShell Environment:**
```powershell
# Run via WSL
wsl bash setup-keycloak.sh

# Or run directly with bash (Git Bash, etc.)
bash setup-keycloak.sh
```

This script automatically creates:
- Realm: `myrealm`
- OIDC Client: `myapp` (Public Client)
- Test user: `testuser` (password: `test123`)

### 3. Access Application

Access the following URLs in your browser:

- **Client App**: http://localhost:3000
- **Keycloak Admin Console**: http://localhost:8080
  - Username: `admin`
  - Password: `admin`

### 4. Run Tests

**WSL/Linux Environment:**
```bash
# Run test script
chmod +x test.sh
./test.sh
```

**Windows PowerShell Environment:**
```powershell
# Run via WSL
wsl bash test.sh

# Or run directly with bash
bash test.sh
```

### 5. Verification Steps

Follow these steps to verify the demo:

```bash
# 1. Navigate to directory in WSL
cd /mnt/d/workspaces/docmoa/test_field/Keycloak/oidc-oauth-demo

# 2. Start services
docker compose up -d

# 3. Wait for Keycloak to fully start (approximately 30-60 seconds)
# Check logs: docker compose logs -f keycloak

# 4. Setup Keycloak (Create Realm, Client, User)
bash setup-keycloak.sh

# 5. Restart Client App (after Realm is created)
docker compose restart client-app

# 6. Run test script
bash test.sh

# 7. Check in browser
# http://localhost:3000
```

### Expected Results

You should see the following results:

- ✅ Keycloak server: http://localhost:8080 (running normally)
- ✅ Client App: http://localhost:3000 (running normally)
- ✅ Realm `myrealm` created successfully
- ✅ Client `myapp` created successfully
- ✅ Test user `testuser` created successfully

**Test User Information:**
- Username: `testuser`
- Password: `test123`

## Flow Diagram

### OAuth 2.0 Authorization Code Flow

```mermaid
sequenceDiagram
    participant User as User<br/>(Browser)
    participant App as Client App<br/>(localhost:3000)
    participant KC as Keycloak<br/>(localhost:8080)

    User->>App: 1. GET /login
    App->>App: 2. Generate State (CSRF protection)
    App->>User: 3. Redirect to Keycloak<br/>(Authorization URL)
    User->>KC: 4. GET /realms/myrealm/protocol/openid-connect/auth<br/>(with code, state)
    KC->>User: 5. Display Login Page
    User->>KC: 6. Submit Credentials
    KC->>KC: 7. Verify Authentication
    KC->>User: 8. Redirect to Callback URL<br/>(Authorization Code)
    User->>App: 9. GET /auth/callback?code=xxx&state=xxx
    App->>App: 10. Verify State
    App->>KC: 11. POST /token<br/>(Exchange Authorization Code)
    KC->>App: 12. Return Access Token + ID Token
    App->>App: 13. Verify ID Token and Extract User Info
    App->>User: 14. Create Session and Display Home Page
```

### Detailed Step Description

1. **User Login Request**: User accesses the `/login` endpoint of the client app
2. **State Generation**: Generate random state value for CSRF protection and store in session
3. **Redirect to Keycloak**: Generate Authorization URL and redirect
4. **Keycloak Authentication Page**: User enters credentials on Keycloak login page
5. **Authentication Processing**: Keycloak verifies user credentials
6. **Authorization Code Issuance**: Upon successful authentication, redirect to callback URL with Authorization Code
7. **Code Exchange**: Client app exchanges Authorization Code for Access Token and ID Token
8. **Token Verification**: Verify ID Token and extract user information
9. **Session Creation**: Store user information in session and display home page

## Testing

### Automated Testing

```bash
# Run test script
./test.sh
```

Test Items:
- ✅ Keycloak Health Check
- ✅ Client App Health Check
- ✅ Realm Configuration Verification
- ✅ Client Configuration Verification

**Example Test Script Output:**

```bash
==========================================
Keycloak OIDC/OAuth 2.0 Demo Test
==========================================

1. Keycloak Health Check...
   ✓ Keycloak server is running normally.

2. Client App Health Check...
   ✓ Client app is running normally.
   Response: {"status":"ok","keycloak_initialized":true,"timestamp":"2025-11-27T..."}

3. Realm Verification...
   ✓ Realm 'myrealm' is configured correctly.
   Issuer: http://localhost:8080/realms/myrealm

4. Client Verification...
   ✓ Realm configuration is complete.

==========================================
All tests passed!
==========================================
```

### Manual Testing

1. **Browser Testing**:
   - Access http://localhost:3000
   - Click "Login" button
   - Enter the following information on Keycloak login page:
     - Username: `testuser`
     - Password: `test123`
   - After successful login, verify user information

2. **API Testing**:
   ```bash
   # Health Check
   curl http://localhost:3000/health
   
   # Keycloak Realm Verification
   curl http://localhost:8080/realms/myrealm/.well-known/openid-configuration
   ```

**Example Health Check API Response:**

```json
{
  "status": "ok",
  "keycloak_initialized": true,
  "timestamp": "2025-11-27T12:00:00.000Z"
}
```

**Example Keycloak Realm OpenID Configuration:**

```json
{
  "issuer": "http://localhost:8080/realms/myrealm",
  "authorization_endpoint": "http://localhost:8080/realms/myrealm/protocol/openid-connect/auth",
  "token_endpoint": "http://localhost:8080/realms/myrealm/protocol/openid-connect/token",
  "userinfo_endpoint": "http://localhost:8080/realms/myrealm/protocol/openid-connect/userinfo",
  "jwks_uri": "http://localhost:8080/realms/myrealm/protocol/openid-connect/certs",
  ...
}
```

## File Structure

```
oidc-oauth-demo/
├── README.md                 # This file
├── docker-compose.yml        # Docker Compose configuration
├── setup-keycloak.sh        # Keycloak automated setup script
├── test.sh                   # Test script
├── screenshots/              # Demo screenshots
│   └── demo.gif             # Demo animation
└── client-app/              # Node.js Express client app
    ├── Dockerfile
    ├── package.json
    ├── server.js            # Main server code
    └── .dockerignore
```

## Environment Variables

### Docker Compose Environment Variables

- `KEYCLOAK_ADMIN`: Keycloak administrator username (default: `admin`)
- `KEYCLOAK_ADMIN_PASSWORD`: Keycloak administrator password (default: `admin`)

### Client App Environment Variables

- `KEYCLOAK_URL`: Keycloak server URL (default: `http://keycloak:8080`)
- `KEYCLOAK_REALM`: Realm name (default: `myrealm`)
- `KEYCLOAK_CLIENT_ID`: Client ID (default: `myapp`)
- `PORT`: Client app port (default: `3000`)

## Troubleshooting

### Keycloak Not Starting

```bash
# Check Keycloak logs
docker-compose logs keycloak

# Restart Keycloak container
docker-compose restart keycloak
```

### Client App Cannot Connect to Keycloak

```bash
# Check network
docker network ls
docker network inspect oidc-oauth-demo_keycloak-network

# Check client app logs
docker-compose logs client-app
```

### Realm or Client Not Created

```bash
# Wait for Keycloak to fully start (maximum 120 seconds)
# setup-keycloak.sh script waits automatically, but you can verify manually:

curl -f http://localhost:8080/realms/master/.well-known/openid-configuration

# Re-run setup script when ready
bash setup-keycloak.sh
```

### Known Issues and Solutions

This demo discovered and resolved the following issues during verification:

1. **Health Check Endpoint Issue**
   - Keycloak 26.x returns 404 for `/health/ready` endpoint
   - Solution: Use `/realms/master/.well-known/openid-configuration`

2. **Docker Compose Configuration**
   - `version: '3.8'` attribute causes obsolete warning
   - Solution: Remove version attribute (latest Docker Compose doesn't require version)

3. **Client App Initialization Timing**
   - Client-app starts before Keycloak is fully ready, causing connection failure
   - Solution: Added retry logic (maximum 30 attempts, 2-second intervals)

4. **Realm Creation Required**
   - `myrealm` Realm is not automatically created
   - Solution: Run `setup-keycloak.sh` script

### Port Conflicts

If other applications are using ports 8080 or 3000:

```yaml
# Change ports in docker-compose.yml
ports:
  - "8081:8080"  # Keycloak
  - "3001:3000"  # Client App
```

And modify `KEYCLOAK_URL` environment variable in `setup-keycloak.sh`:

```bash
KEYCLOAK_URL=http://localhost:8081 ./setup-keycloak.sh
```

## Cleanup

To clean up all containers and resources:

```bash
# Stop and remove containers
docker-compose down

# Also remove volumes
docker-compose down -v
```

## References

- [Keycloak Official Documentation](https://www.keycloak.org/documentation)
- [OAuth 2.0, OIDC, SAML Comparison Document](../../../../docs/06-etc/infomation/oidc-saml-oauth.html)
- [Keycloak OIDC/OAuth 2.0 Demo Document](../../../../docs/05-Software/Keycloak/oidc-oauth-demo.html)
- [GitHub Repository](https://github.com/great-stone/keycloak-oidc-oauth-demo)

## License

MIT

