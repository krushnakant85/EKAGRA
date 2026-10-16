# Student Life OS â€” Java SE Calculation Engine

A lightweight, high-performance, dependency-free calculation daemon built using standard Java SE (`com.sun.net.httpserver`).

---

## 1. Purpose of the Java Engine
The Java Calculation Engine performs deterministic physiological, nutritional, and metabolic calculations for the Student Life OS platform. Specifically, it computes:
- **Basal Metabolic Rate (BMR)** using the Mifflin-St Jeor equation.
- **Total Daily Energy Expenditure (TDEE)** across 5 physical activity tiers.
- **Maintenance, Moderate Deficit (-300 kcal), and Moderate Surplus (+300 kcal) Targets** for student wellness and fitness goals.

## 2. Why Java is Used in Student Life OS
- **Deterministic Numeric Precision**: Java provides strictly typed floating-point and integer arithmetic conforming to IEEE 754 standards.
- **Isolated Service Architecture**: Separates computationally intensive algorithms from the Node.js event loop, preventing CPU-bound blocking.
- **Zero Third-Party Dependencies**: Implemented purely using Java SE standard library (`com.sun.net.httpserver`, `java.util.concurrent`), eliminating framework overhead (no Spring Boot, Tomcat, or external JSON libraries required).
- **Thread-Safe Concurrency**: Bounded thread pool handles concurrent client requests safely.

## 3. Directory Structure
```
java-engine/
â”œâ”€â”€ build.ps1           # Standardized PowerShell build script
â”œâ”€â”€ run.ps1             # Standardized PowerShell run script
â”œâ”€â”€ test.ps1            # Unit and concurrency test runner
â”œâ”€â”€ README.md           # Engine documentation (this file)
â”œâ”€â”€ src/
â”‚   â”œâ”€â”€ main/java/com/studentlifeos/engine/
â”‚   â”‚   â”œâ”€â”€ EngineServer.java               # HttpServer daemon, routing, and lifecycle
â”‚   â”‚   â””â”€â”€ calculator/
â”‚   â”‚       â”œâ”€â”€ CalorieCalculator.java      # Mifflin-St Jeor formulas and validation
â”‚   â”‚       â””â”€â”€ CalorieResult.java          # Immutable calculation result model
â”‚   â””â”€â”€ test/java/com/studentlifeos/engine/
â”‚       â”œâ”€â”€ calculator/
â”‚       â”‚   â””â”€â”€ CalorieCalculatorTest.java  # Dependency-free unit test suite
â”‚       â””â”€â”€ test/
â”‚           â””â”€â”€ EngineConcurrencyTest.java  # Multi-threaded stress and resilience test
â””â”€â”€ out/                # Compiled .class files (git-ignored)
```

## 4. Requirements
- **Java SE Development Kit (JDK) 17+** (JDK 17, 21, or newer recommended)
- **PowerShell 5.1+** (Windows) or standard terminal

## 5. Build Commands
Run from the `java-engine/` directory:
```powershell
.\build.ps1
```
Or manually using `javac`:
```bash
javac -d out -encoding UTF-8 src/main/java/com/studentlifeos/engine/*.java src/main/java/com/studentlifeos/engine/calculator/*.java src/test/java/com/studentlifeos/engine/calculator/*.java src/test/java/com/studentlifeos/engine/test/*.java
```

## 6. Run Commands
Run from the `java-engine/` directory:
```powershell
.\run.ps1
```
Or manually using `java`:
```bash
java -cp out com.studentlifeos.engine.EngineServer
```

To run the automated Java unit & concurrency tests:
```powershell
.\test.ps1
```

## 7. Default Port
- Default Port: `8081`
- Base URL: `http://localhost:8081`

## 8. Environment Variable & CLI Port Overrides
The server resolves its port in the following priority order:
1. **Command-Line Argument**:
   ```bash
   java -cp out com.studentlifeos.engine.EngineServer 8085
   ```
2. **`JAVA_ENGINE_PORT` Environment Variable**:
   ```powershell
   $env:JAVA_ENGINE_PORT="8085"
   .\run.ps1
   ```
3. **`ENGINE_PORT` Environment Variable**: Fallback environment variable.
4. **`PORT` Environment Variable**: Standard cloud/container environment variable.
5. **Default**: `8081`

*Note: Port numbers must be valid integers between 1 and 65535. Out-of-bounds or non-numeric values fail immediately with a clear error.*

## 9. Health Endpoint
- **Method**: `GET`
- **Path**: `/health`
- **Response Status**: `200 OK`
- **Response Headers**: `Content-Type: application/json; charset=UTF-8`
- **Response Body**:
  ```json
  {
    "status": "healthy",
    "service": "student-life-os-java-engine"
  }
  ```

## 10. Calculation Endpoint
- **Method**: `POST`
- **Path**: `/calculate/calories`
- **Required Headers**: `Content-Type: application/json`

### Validation Rules
| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `age` | Integer | 13 to 100 | Age in years |
| `gender` | String | `"male"` or `"female"` (case-insensitive) | Biological sex required for Mifflin-St Jeor |
| `height_cm` | Number | 50.0 to 250.0 cm | Height in centimeters |
| `weight_kg` | Number | 20.0 to 300.0 kg | Body weight in kilograms |
| `activity_level` | String | `sedentary`, `light`, `moderate`, `very_active`, `extremely_active` | Physical activity level |

## 11. Example Request
```bash
curl -X POST http://localhost:8081/calculate/calories \
  -H "Content-Type: application/json" \
  -d '{
    "age": 22,
    "gender": "male",
    "height_cm": 178,
    "weight_kg": 75,
    "activity_level": "moderate"
  }'
```

## 12. Example Response
### Success (`200 OK`):
```json
{
  "success": true,
  "data": {
    "bmr": 1758,
    "tdee": 2724,
    "maintenance_calories": 2724,
    "moderate_deficit_calories": 2424,
    "moderate_surplus_calories": 3024
  }
}
```

### Validation Error (`400 Bad Request`):
```json
{
  "success": false,
  "error": "Age must be between 13 and 100."
}
```

### Method Not Allowed (`405 Method Not Allowed`):
```json
{
  "success": false,
  "error": "Method not allowed. Use POST."
}
```

## 13. How Node.js Communicates with the Engine
1. Node.js backend configuration (`backend/src/config/environment.js`) exposes `javaEngine.url` (defaults to `http://localhost:8081` via `process.env.JAVA_ENGINE_URL`).
2. `CalorieService` (`backend/src/services/calorieService.js`) constructs the JSON payload from user profile parameters and sends an HTTP POST to `${javaEngine.url}/calculate/calories`.
3. If the Java engine is unavailable or uncontactable, `CalorieService` catches the network error and throws a user-friendly `HTTP 503 SERVICE_UNAVAILABLE` error without exposing raw stack traces.

## 14. Troubleshooting
- **Port already in use**:
  Check which process is using port 8081:
  ```powershell
  Get-NetTCPConnection -LocalPort 8081
  ```
  Terminate the lingering process or start EngineServer on an alternate port:
  ```powershell
  .\run.ps1 8085
  ```
- **Invalid port error**:
  Ensure `JAVA_ENGINE_PORT` is an integer between 1 and 65535.
- **Missing Java compiler (`javac`)**:
  Ensure JDK (not just JRE) is installed and available in your system `PATH`. Run `javac -version` to confirm.

## 15. How to Stop the Engine
- **Interactive Terminal**: Press `Ctrl + C`. The registered JVM shutdown hook will initiate a graceful shutdown, wait up to 1 second for active requests, terminate the thread pool, and close the server cleanly.
- **Background Task / Script**: Send SIGINT or SIGTERM, or terminate via process ID (`Stop-Process -Id <pid>`).
