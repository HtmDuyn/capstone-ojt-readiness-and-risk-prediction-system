#  OJT Readiness & Risk Prediction System

> **Graduation Capstone Project**  
> **FPT University – Information Systems**  
> **Academic Year: 2025 – 2026**

Deployment: [Render backend and Vercel frontend configuration](backend/docs/deployment.md).

An AI-powered **On-the-Job Training (OJT) Management System** that centralizes internship management while integrating Machine Learning to predict students who are at risk of delaying their internship (OJT). The system supports students, Academic Office, Enterprise Relations Office, and companies through an integrated web platform.

---

# Project Overview

The **OJT Readiness & Risk Prediction System** is a web-based Information System developed as a Graduation Capstone Project at FPT University.

Traditional internship management is often fragmented across Excel files, Google Forms, and emails, making it difficult for universities to monitor students' academic progress and detect those who may fail to meet internship requirements on time.

This project addresses these challenges by combining:

- Internship Management System
- Artificial Intelligence Risk Prediction
-  Decision Support Dashboard
- Early Warning Notification System

Unlike existing Internship Management Systems that mainly focus on administrative workflows, this project predicts students' OJT readiness before the internship semester begins, enabling universities to take proactive actions.

---

# Stakeholders

The system supports five main user groups:

- 👨‍🎓 Students
- 🏫 Academic Office
- 🤝 Enterprise Relations Office
- 🏢 Companies
- ⚙️ Administrator / IT

---

# Core Features

## Quên mật khẩu

Tại trang đăng nhập, chọn **Quên mật khẩu?**, nhập email tài khoản và dùng mã 6 chữ số trong email để đặt mật khẩu mới. Mã có hiệu lực trong 10 phút và chỉ dùng được một lần.

Script SQL duy nhất cho toàn hệ thống là [db/database](db/database), gồm schema, hàm, trigger cần thiết, dữ liệu nền và luồng OJT hiện tại. Chạy từ thư mục gốc bằng `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/database`. Script dựng lại các bảng ứng dụng, nên chỉ chạy trên DB mới hoặc DB có thể xóa dữ liệu. Cấu hình `SMTP_HOST`, `SMTP_FROM`, `FRONTEND_LOGIN_URL`, và `EMAIL_OUTBOX_KEY` (64 ký tự hex). Thiết lập `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, và `SMTP_PASSWORD` theo máy chủ thư. Backend cần bật tiến trình gửi email (`PROVISIONING_JOBS_ENABLED` mặc định bật).

## Student

### Academic Management

- Login & Authentication
- Manage personal profile
- View current GPA
- View completed credits
- View remaining credits
- Track curriculum progress
- Check OJT eligibility

### AI Support

- View AI Risk Score
- Receive early warning notifications
- View AI warning history
- View missing OJT requirements
- AI-powered learning roadmap recommendation *(using an external recommendation model)*

### Internship

- Browse partner companies
- Browse internship positions
- Register internship preferences
- Track application status

### During Internship

- View assigned tasks
- Update internship progress
- View company evaluations

### Support

- Submit requests
- Receive announcements from university and companies

---

## Academic Office

### Academic Management

- Create academic years
- Create OJT semesters
- Import student academic records
- Manage curriculum
- Configure OJT requirements
- Manage students
- Approve internship registration
- Verify internship eligibility

### AI Dashboard

- Student Risk Dashboard
- High-risk student monitoring
- OJT eligibility statistics
- Risk analytics

### Supporting Classes

- Receive AI recommendations
- Create supporting classes
- Notify students
- Manage registrations

---

## Enterprise Relations Office

### Enterprise Management

- Manage partner companies
- Manage internship positions
- Manage available internship slots

### Internship Coordination

- Receive eligible students
- Assign students to companies
- Monitor acceptance status
- Reassign rejected students

### Dashboard

- Enterprise feedback
- Acceptance rate
- Internship statistics

---

## Enterprise

### Recruitment

- Manage internship positions
- Review student profiles
- Accept / Reject applicants

### Internship Monitoring

- Assign internship tasks
- Monitor student progress
- Report incidents

### Evaluation

- Evaluate internship performance
- Submit final evaluation

---

## Administrator / IT

### System Administration

- User Management
- Account role assignment using five fixed actors (ADMIN, ACADEMIC, OJT_COORD, ENTERPRISE, STUDENT)
- System Configuration

### AI Administration

- AI Model Management
- AI Version Control
- Risk Threshold Configuration
- AI Monitoring

### Notification

- Email Configuration
- Notification Templates
- System Notifications

---

# rtificial Intelligence Module

## AI Objective

The core AI module predicts:

> **Risk of Delayed OJT**

The learning roadmap recommendation is **NOT trained within this project** and will use an existing recommendation model.

---

## Machine Learning Workflow

```text
Student Academic Data
          │
          ▼
 Data Cleaning
          │
          ▼
 Feature Engineering
          │
          ▼
Random Forest Classifier
          │
          ▼
Risk Prediction
          │
          ▼
Risk Score
          │
          ▼
Early Warning
          │
          ▼
Dashboard & Notification
```

---

## Dataset Features

| Feature | Description |
|----------|-------------|
| Student ID | Display only (excluded from training) |
| Current GPA | Current cumulative GPA |
| Total Program Credits | Total curriculum credits |
| Completed Credits | Credits completed |
| Remaining Credits | Credits remaining |
| Failed Subjects | Current failed courses |
| Retake Count | Number of retakes |
| Missing Prerequisites | Remaining prerequisite courses |
| Current Semester | Current academic semester |
| Leave of Absence | Number of leave semesters |
| Continuous Semesters | Continuous study duration |
| Academic Warnings | Academic warning count |
| Planned OJT Semester | Target internship semester |
| Label | 0 = On Time, 1 = Delayed OJT |

---

## Machine Learning Models

### Primary Model

- Random Forest Classifier

### Baseline Model

- Logistic Regression

### Problem Type

Binary Classification

---

# System Architecture

```text
                React Frontend
                      │
          RESTful API (Node.js)
                      │
        ┌─────────────┴─────────────┐
        │                           │
  SQL Server               Python AI Service
                                      │
                           Machine Learning Model
```

---

# Technology Stack

## Frontend

- React.js
- Vite
- TypeScript
- Tailwind CSS
- React Router
- Axios

---

## Backend

- Node.js
- Express.js
- RESTful API
- JWT Authentication

---

## Artificial Intelligence

- Python
- Scikit-learn
- Pandas
- NumPy
- Joblib
- Matplotlib

---

## Database

- SQL Server

---

## DevOps & Tools

- Git
- GitHub
- Docker
- Postman
- Figma
- Visual Studio Code

---

# 🚀 Getting Started

## Clone Repository

```bash
git clone https://github.com/HtmDuyn/capstone-ojt-readiness-and-risk-prediction-system.git
```

---

## Frontend

```bash
cd frontend
npm install
npm run dev
```

---

## Backend

```bash
cd backend
npm install
npm run dev
```

---

## AI Module

```bash
cd ai
pip install -r requirements.txt
python train.py
```

---

# Project Modules

- Authentication & Authorization
- Student Management
- Academic Management
- Internship Management
- Enterprise Management
- AI Risk Prediction
- Early Warning System
- Decision Support Dashboard
- Notification System
- Reports & Analytics

---

# 📚 Documentation

Project documentation is available in the **docs/** directory.

Including:

- Proposal
- Literature Review
- Business Requirements
- BPMN
- ERD
- Database Design
- API Documentation
- AI Documentation
- Capstone Reports
- User Manual

---

---


# Research Contribution

Compared with existing Internship Management Systems, this project introduces:

- AI-powered OJT Risk Prediction
- Early Warning System
- Decision Support Dashboard
- Supporting Class Recommendation
- Centralized OJT Management
- University–Student–Enterprise Integration
- AI-assisted Academic Decision Making

---

# Team

**Graduation Capstone Project**

**FPT University**

**Major:** Information Systems

**Academic Year:** 2026

| Name | Role |
|------|------|
| Hoang Tran My Duyen | Team Leader |
| Pham Minh Tuan | Member |
| Le Minh Nhat | Member |
| Tran Thi Thu Ha | Member |
| Nguyen Minh Hai | Member |

**Supervisor**

Mr. Tran Thanh Nguyen

---

# License

This project is developed exclusively for academic and research purposes as part of the Graduation Capstone Project at FPT University.

© 2025–2026 OJT Readiness & Risk Prediction System Team. All Rights Reserved.


### Gemini CV extraction and weighted matching

Backend configuration (keep the real key only in untracked backend/.env):

```env
OJT_GEMINI_ENABLED=true
GEMINI_API_KEY=your-private-key
GEMINI_MODEL=gemini-3.5-flash-lite
```

Restart the backend after changing configuration. Gemini now extracts CVs and recruitment posts and assesses each matching criterion. Existing Claude extractions are not reused for the Gemini model: students must analyze and confirm their current CV again; the recruitment extraction worker processes published posts for the configured model automatically. No database reset is required.

Students can configure required skills (default 45%), suitable majors (30%), preferred skills (15%) and other requirements (10%) in the matching panel. The defaults do not lock student preferences. Weights must be integers totaling 100%. Each position excludes blank employer groups and renormalizes the remaining user weights; required skills plus suitable majors with defaults become 60%/40%. Other-only vacancies use 100% other requirements. A vacancy whose applicable groups all have user weight zero is not ranked. Cards display applicability, effective weights and criterion contributions. Suitable majors are compared with the official school major. Experiences, projects and languages are supporting evidence within these four groups. Scores are recommendations, not hiring probabilities or OJT eligibility.

Matching assesses at most 100 ready positions per request, in batches of 10. Larger sets return an explicit input-limit error. Component scores are cached per position for 30 minutes in backend memory, keyed by student/profile/model/rubric/job content. Changing weights reuses those scores, and newly ready positions are assessed separately without reassessing unchanged positions. Source changes are rechecked before returning results.

During matching, newly ready recruitment posts do not cancel an in-flight assessment. Scores stay attached to the original position/post and extraction source; closed, full, removed or edited positions are excluded, and remaining capacity/application permissions are refreshed before display. Newly ready positions can be included by refreshing recommendations. A changed CV still requires a fresh matching request.

### Structured recruitment requirements

Recruitment positions store four independent text fields: RequiredSkills, PreferredSkills, SuitableMajors and OtherRequirements (API: requiredSkills, preferredSkills, suitableMajors, otherRequirements). The old Requirements column and API field are removed. The enterprise create/edit form and enterprise, student, candidate and QHDN detail displays use the same four groups. Only one group needs content; required skills may be blank. The combined normalized content is limited to 20,000 characters; each nonempty skill or major line is limited to 300 characters.

The canonical db/database fresh-build script includes the new columns, validation constraints and grouped recruitment fixtures. Run that script yourself and restart the backend with the updated source together; no compatibility migration is included. Gemini extraction cites the separate source groups, preserves REQUIRED/PREFERRED skill importance and classifies suitable majors as EDUCATION.
