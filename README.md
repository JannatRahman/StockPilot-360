# StockPilot 360

### Multi-Tenant Inventory Management & Business Intelligence SaaS

StockPilot 360 is a centralized inventory management and business intelligence platform designed to help businesses manage products, warehouses, procurement, sales, suppliers and inventory operations through one unified system.

The platform aims to improve inventory visibility, streamline business workflows, reduce stock-related losses and support better operational decision-making.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Key Features](#key-features)
- [User Roles](#user-roles)
- [Technology Stack](#technology-stack)
- [Project Architecture](#project-architecture)
- [Design System](#design-system)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Database Setup](#database-setup)
- [Running the Application](#running-the-application)
- [Testing](#testing)
- [Project Screenshots](#project-screenshots)
- [Deployment](#deployment)
- [Known Limitations](#known-limitations)
- [Documentation](#documentation)
- [Team and Contributions](#team-and-contributions)

---

## Project Overview

Many businesses struggle with inventory accuracy, warehouse coordination, purchasing, sales fulfillment and financial visibility.

StockPilot 360 aims to solve these problems by bringing essential business operations together in a centralized SaaS platform.

The application is designed for retailers, wholesalers, distributors and organizations operating multiple warehouses.

### Project Objectives

- Centralize inventory and warehouse management.
- Improve stock visibility and accuracy.
- Organize procurement and supplier operations.
- Manage sales orders and fulfillment.
- Support inventory valuation and financial analysis.
- Provide role-based access and organization-level data isolation.
- Deliver useful reports and inventory intelligence.

---

## Key Features

The following describes the project's intended capabilities. Individual implementation status is documented in the detailed project documentation.

### SaaS and Organization Management
- Organization onboarding and settings.
- Organization-specific configurations.
- Role-based user access.
- Subscription and usage management.

### Authentication and Authorization
- User registration and login.
- Session management.
- Role-based access control.
- Protected application routes.

### Product and Inventory Management
- Product catalog management.
- Product categories and organization.
- Stock balance monitoring.
- Stock adjustment and movement history.
- Inventory tracking.

### Warehouse Management
- Multiple warehouse management.
- Warehouse-wise inventory visibility.
- Stock transfer workflows.
- Receiving and dispatch operations.

### Procurement and Supplier Management
- Supplier management.
- Purchase order management.
- Goods receiving.
- Partial receiving workflows.

### Sales and Order Management
- Sales order management.
- Stock reservation.
- Order fulfillment.
- Partial fulfillment and backorder handling.

### Inventory Intelligence
- Low-stock identification.
- Reorder suggestions.
- Stock monitoring.
- Inventory analysis.

### Financial Management
- FIFO inventory valuation.
- Weighted Average Cost calculation.
- Cost of Goods Sold (COGS).
- Gross profit and inventory valuation analysis.

### Reports and Analytics
- Inventory reports.
- Warehouse reports.
- Purchasing and sales reports.
- Financial insights.
- Operational dashboards.

---

## User Roles

StockPilot 360 is designed around role-based access control.

| Role | Responsibility |
|---|---|
| Super Admin | Platform-wide administration |
| Organization Owner | Organization management |
| Organization Admin | Organization-level administration |
| Inventory Manager | Inventory operations |
| Warehouse Manager | Warehouse operations |
| Procurement Officer | Purchasing and supplier management |
| Sales Manager | Sales and order management |
| Finance Officer | Financial monitoring and reports |
| Viewer/Auditor | Read-only access where permitted |

Actual permissions depend on the implemented authorization configuration.

---

## Technology Stack

The following table identifies the main technology categories. Confirm exact package names and versions against the current project before submission.

| Category | Technology |
|---|---|
| Frontend Framework | Next.js |
| UI Library | React |
| Programming Language | TypeScript |
| Styling | Tailwind CSS |
| Backend | Next.js server-side functionality |
| Database | [Confirm actual database] |
| ORM | [Confirm actual ORM] |
| Authentication | [Confirm actual authentication solution] |
| Charts | [Confirm actual chart library] |
| Version Control | Git and GitHub |
| Deployment | [Confirm actual deployment provider] |

---

## Project Architecture

StockPilot 360 follows a Next.js-based full-stack application approach.

The architecture is organized around:

1. **Presentation Layer:** User interface, pages, dashboards and reusable components.
2. **Application Layer:** Server-side operations, API handling and business workflows.
3. **Authentication and Authorization:** User identity, roles and permissions.
4. **Data Access Layer:** Database queries and business data operations.
5. **Database Layer:** Persistent organization and operational data.

The detailed architecture, database relationships, API documentation and security design are available in the project documentation.

---

## Design System

StockPilot 360 uses a neutral, professional visual identity.

| Color | Hex Code |
|---|---|
| Primary | `#1A120B` |
| Secondary | `#3C2A21` |
| Accent | `#D5CEA3` |
| Background | `#E5E5CB` |

The interface is designed to support consistent navigation, readable dashboards and responsive layouts.

---

## Project Structure

The application uses a Next.js App Router-based structure.

```text
StockPilot-360/
│
├── public/
│
├── prisma/                 # Database schema and related files, if used
│
├── src/
│   ├── app/                # Application routes and pages
│   ├── components/         # Reusable UI components
│   ├── lib/                # Shared utilities and application logic
│   ├── hooks/              # Custom React hooks, if used
│   ├── types/              # Shared TypeScript types, if used
│   └── ...
│
├── docs/                   # Detailed project documentation, if used
│
├── document.md             # Master project documentation
├── README.md               # Project introduction and setup guide
├── package.json
├── tsconfig.json
└── ...
```

The structure above is illustrative. Refer to the actual repository for the complete directory structure.

---

## Getting Started

Follow these steps to run the project locally.

### Prerequisites

Install the following:

- Node.js (compatible with the project's requirements).
- npm.
- Git.
- Required database service.

### 1. Clone the Repository

```bash
git clone https://github.com/JannatRahman/StockPilot-360.git
```

### 2. Navigate to the Project

```bash
cd StockPilot-360
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the project root.

Add the required environment variables based on the project's configuration.

Refer to `.env.example` for the required variable names.

### 5. Configure the Database

Set up the database connection and apply the necessary migrations or schema setup.

See the Database Setup section below.

---

## Environment Variables

Create a `.env` file containing the environment variables required by the application.

Example structure:

```env
DATABASE_URL="your_database_connection_string"

AUTH_SECRET="your_auth_secret"

# Add other required variables here
```

**Important:**

- Use actual variable names from the project configuration.
- Never commit real credentials or API keys.
- Keep `.env` in `.gitignore`.
- Provide `.env.example` with placeholder values only.

---

## Database Setup

Follow the database setup commands used by the actual project.

If Prisma is used, the commands may look like:

```bash
npx prisma generate
npx prisma migrate dev
```

If seed data is configured:

```bash
npx prisma db seed
```

These commands are examples for a Prisma-based project. Use only the commands supported by the actual database configuration and package scripts.

---

## Running the Application

Start the development server:

```bash
npm run dev
```

Open the following URL in your browser:

```text
http://localhost:3000
```

### Production Build

```bash
npm run build
```

### Production Server

```bash
npm run start
```

---

## Testing

The project should be evaluated using both black box and white box testing.

### Black Box Testing

Evaluates observable application behavior, including:

- Authentication workflows.
- User permissions.
- Product and inventory operations.
- Purchasing and sales workflows.
- Form validation.
- Responsive behavior.
- Tenant isolation.

### White Box Testing

Evaluates internal implementation, including:

- Business logic.
- FIFO and WAC calculations.
- Stock reservation.
- Tenant authorization.
- Role-based permissions.
- Database transactions.
- Error handling.

Testing commands and execution results will be documented according to the testing tools configured in the project.

---

## Project Screenshots

Screenshots of the actual application will be added here.

Recommended screenshots:

- Landing Page
- Authentication Pages
- Super Admin Dashboard
- Organization Dashboard
- Inventory Management
- Warehouse Management
- Procurement Management
- Sales Management
- Financial Dashboard
- Reports and Analytics

---

## Deployment

**Live Application:** [Add deployed application URL]

**GitHub Repository:**  
https://github.com/JannatRahman/StockPilot-360

Deployment instructions, environment configuration and infrastructure details should be documented separately.

---

## Known Limitations

Known limitations and incomplete functionality will be recorded here based on implementation and testing results.

See the detailed project documentation for the current implementation status and future improvements.

---

## Documentation

The detailed project documentation is maintained in `document.md` and, where applicable, the `docs/` directory.

The documentation covers:

- Project overview and business requirements.
- Product requirements and functional specifications.
- Software requirements.
- User roles and permissions.
- System architecture.
- Database design and ERD.
- API documentation.
- Authentication and tenant isolation.
- UI/UX design.
- Project management.
- Black box and white box testing.
- Test execution and QA reports.
- Bug tracking.
- Reports and financial calculations.
- AI usage and verification.
- Final presentation and delivery.

---

## Team and Contributions

| Team Member | Role | Contribution |
|---|---|---|
| [Member Name] | [Assigned Role] | [Actual Contribution] |
| [Member Name] | [Assigned Role] | [Actual Contribution] |
| [Member Name] | [Assigned Role] | [Actual Contribution] |
| [Member Name] | [Assigned Role] | [Actual Contribution] |
| [Member Name] | [Assigned Role] | [Actual Contribution] |

Individual contributions should be supported by relevant Git commits, assigned tasks, documentation or other project evidence.

---

## Project Status

**Project:** StockPilot 360  
**Category:** Inventory Management and Business Intelligence SaaS  
**Development:** [Current Status]  
**Documentation:** In Progress  
**Testing:** [Current Status]  
**Deployment:** [Current Status]

---

## License

[Specify the applicable project license, or state that the project is currently unlicensed.]