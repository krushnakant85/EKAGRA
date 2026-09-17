# Student Life OS

A centralized personal growth and activity tracking platform for college students.

## Architecture & Technology Stack

- **Frontend**: HTML5, CSS3, Vanilla JavaScript (ES6+ Modules)
- **Backend**: Node.js + Express.js
- **Database**: MySQL
- **Calculation & Analytics Engine**: Java SE (Independent Lightweight Daemon)
- **Version Control**: Git + GitHub

## Project Structure

```
Student-Life-OS/
├── backend/
│   └── src/
│       ├── config/          # Database, environment, and app configuration
│       ├── routes/          # Express route definitions
│       ├── controllers/     # HTTP request handlers
│       ├── services/        # Business logic and cross-module workflows
│       ├── repositories/    # MySQL query layers and prepared statements
│       ├── middlewares/     # Authentication, validation, and error middlewares
│       └── utils/           # Shared utility functions
│
├── frontend/
│   ├── css/
│   │   ├── components/      # Reusable UI component styling
│   │   └── pages/           # View-specific stylesheets
│   └── js/
│       ├── core/            # Router, state store, and API client
│       ├── services/        # Client-side API integration services
│       ├── components/      # Modular UI components
│       ├── views/           # Page view controllers
│       └── utils/           # Formatters, DOM helpers, date utilities
│
├── java-engine/
│   └── src/
│       └── main/
│           └── java/
│               └── com/
│                   └── studentlifeos/
│                       └── engine/   # Core algorithms, aggregation & analytics
│
├── database/                # Schema definitions, migrations, and seeds
├── docs/                    # Architecture diagrams and specifications
└── README.md
```
