import {
readdirSync,
} from "node:fs";
import path from "node:path";
import swaggerJSDoc from "swagger-jsdoc";
import { addAdminOperations } from '../api/admin/admin.openapi';
import { describeOjtEligibilityResults } from '../modules/eligibility/openapi/frontend-results.openapi';
import { addEnterpriseOperations } from '../modules/enterprise/openapi/enterprise.openapi';
import { describeOjtCertificates } from '../modules/ojt-results/openapi/certificate.openapi';
import { describeOfficialResults } from '../modules/ojt-results/openapi/result.openapi';
import { addRecruitmentOperations } from '../modules/recruitment/openapi/recruitment.openapi';
import { describeCvExtraction } from '../modules/student-portal/openapi/cv-extraction.openapi';
import { describeJobMatching } from '../modules/student-portal/openapi/job-matching.openapi';
import { addPortalOperations } from '../modules/student-portal/openapi/portal.openapi';
import { addStudentTaskOperations,describeStudentTaskResponses } from '../modules/student-portal/openapi/task.openapi';
import { describeStudentWorkflow } from '../modules/students/openapi/student-workflow.openapi';
import { describeImportWorkflow } from './import-workflow-contracts';
import { describeRestOperations } from './rest-operations';
import { describeAcademicContracts,describeAcademicOperationContracts } from './swagger-academic-contracts';
import { describeAcademicRest } from './swagger-academic-rest';
import { describeFeResponses } from './swagger-fe-contracts';
import { describeHandoffWorkflow } from './swagger-handoff-workflow';
import { describeManualInputs } from './swagger-inputs';
import { describeListBaseFields } from './swagger-list-base-fields';
import { describeAdditionalListResponses,describeListResponses } from './swagger-list-contracts';
import { describeMergedDetailLists } from './swagger-merged-details';
import { groupSwaggerByRole } from './swagger-role-groups';
import { describeMergedSearchResponses } from './swagger-search-contracts';
import { describeStudentRest } from './swagger-student-rest';

const modulesDirectory =
  path.resolve(
    __dirname,
    "../modules",
  );

const collectApiFiles = (
  directory: string,
): string[] => {
  return readdirSync(
    directory,
    {
      withFileTypes: true,
    },
  ).flatMap(
    (entry) => {
      const entryPath =
        path.join(
          directory,
          entry.name,
        );

      if (
        entry.isDirectory()
      ) {
        return collectApiFiles(
          entryPath,
        );
      }

      return /\.(ts|js|openapi\.yaml)$/.test(
        entry.name,
      )
        ? [entryPath]
        : [];
    },
  );
};

const options: swaggerJSDoc.Options =
  {
    definition: {
      openapi: "3.0.0",

      info: {
        title:
          "API quản lý OJT",

        version:
          "1.0.0",

        description:
          "Quản lý học vụ, tuyển dụng và thực tập OJT.",
      },

      servers: [
        {
          url:
            "http://localhost:3000",

          description:
            "Máy chủ phát triển",
        },

        {
          url:
            "https://capstone-ojt.onrender.com",

          description:
            "Máy chủ triển khai",
        },
      ],

      components: {
        securitySchemes: {
          bearerAuth: {
            type:
              "http",

            scheme:
              "bearer",

            bearerFormat:
              "JWT",

            description:
              "Enter JWT token only.",
          },
        },

        schemas: {
          /*
           * =========================
           * ERROR
           * =========================
           */
          ErrorResponse: {
            type:
              "object",

            properties: {
              success: {
                type:
                  "boolean",

                example:
                  false,
              },

              errorCode: {
                type:
                  "string",

                example:
                  "INVALID_CREDENTIALS",
              },

              message: {
                type:
                  "string",

                example:
                  "Invalid email or password.",
              },
            },
          },

          /*
           * =========================
           * LOGIN
           * =========================
           */
          LoginRequest: {
            type:
              "object",

            required: [
              "email",
              "password",
            ],

            properties: {
              email: {
                type:
                  "string",

                format:
                  "email",

                example:
                  "admin@ojtrpa.edu.vn",
              },

              password: {
                type:
                  "string",

                format:
                  "password",

                example:
                  "Password@123",
              },
            },
          },

          LoginResponse: {
            type:
              "object",

            properties: {
              success: {
                type:
                  "boolean",

                example:
                  true,
              },

              message: {
                type:
                  "string",

                example:
                  "Login successful",
              },

              token: {
                type:
                  "string",

                example:
                  "eyJhbGciOiJIUzI1NiIs...",
              },
              mustChangePassword: {
                type: "boolean",
                description: "Change the temporary password before using protected business APIs.",
                example: false,
              },
              user: { $ref: "#/components/schemas/UserResponse" },
            },
          },

          /*
           * =========================
           * USER
           * =========================
           */
          UserResponse: {
            type:
              "object",

            properties: {
              mustChangePassword: { type: "boolean", example: false },
              phone: { type: "string", nullable: true },
              createdAt: { type: "string", format: "date-time" },
              updatedAt: { type: "string", format: "date-time" },
              lastLoginAt: { type: "string", format: "date-time", nullable: true },
              id: {
                type:
                  "integer",

                example:
                  1,
              },

              username: {
                type:
                  "string",

                example:
                  "admin01",
              },

              email: {
                type:
                  "string",

                format:
                  "email",

                example:
                  "admin@ojtrpa.edu.vn",
              },

              fullName: {
                type:
                  "string",

                example:
                  "System Administrator",
              },

              status: {
                type:
                  "string",

                example:
                  "ACTIVE",
              },

              roleCode: {
                type:
                  "string",

                nullable:
                  true,

                example:
                  "ADMIN",
              },

              roleName: {
                type:
                  "string",

                nullable:
                  true,

                example:
                  "System Administrator",
              },
            },
          },

          CurrentUserResponse: {
            type:
              "object",

            properties: {
              success: {
                type:
                  "boolean",

                example:
                  true,
              },

              message: {
                type:
                  "string",

                example:
                  "User profile retrieved successfully",
              },

              user: {
                $ref:
                  "#/components/schemas/UserResponse",
              },
            },
          },

          /*
           * =========================
           * LOGOUT
           * =========================
           */
          LogoutResponse: {
            type:
              "object",

            properties: {
              success: {
                type:
                  "boolean",

                example:
                  true,
              },

              message: {
                type:
                  "string",

                example:
                  "Logout successful",
              },
            },
          },
        },
      },
    },

    apis:
      collectApiFiles(
        modulesDirectory,
      ),
  };

const swaggerWithQhdn = swaggerJSDoc(options);

addAdminOperations(swaggerWithQhdn);

addEnterpriseOperations(swaggerWithQhdn as Record<string, any>);

addRecruitmentOperations(swaggerWithQhdn as Record<string, any>);

describeOfficialResults(swaggerWithQhdn as Record<string, any>);

describeMergedSearchResponses(swaggerWithQhdn);

describeFeResponses(swaggerWithQhdn);

const describedSpec = describeManualInputs(addPortalOperations(swaggerWithQhdn));

describeOjtEligibilityResults(describedSpec);

describeStudentWorkflow(describedSpec);

describeListResponses(describedSpec);

describeMergedDetailLists(describedSpec);

describeImportWorkflow(describedSpec);

describeAdditionalListResponses(describedSpec);

describeListBaseFields(describedSpec);

describeHandoffWorkflow(describedSpec);

describeAcademicContracts(describedSpec);

addStudentTaskOperations(describedSpec);

export const swaggerSpec = describeOjtCertificates(describeJobMatching(describeCvExtraction(describeStudentTaskResponses(describeAcademicOperationContracts(describeStudentRest(describeRestOperations(describeAcademicRest(groupSwaggerByRole(describedSpec)))))))));

// Keep retired endpoints out of the published OpenAPI document even when
// legacy module annotations still describe their historical behavior.
for (const path of [
  '/api/recruitment/posts',
  '/api/ojt-semesters/{id}/eligible-student-handoffs',
  '/api/ojt-semesters/{id}/students',
  '/api/ojt-registration-windows/{id}/semester-exceptions',
  '/api/ojt-registration-windows/{id}/semester-exceptions/{exceptionId}/revoke',
  '/api/ojt-grade-mappings',
  '/api/eligible-student-handoffs',
  '/api/academic-notifications',
  '/api/academic-notifications/{id}',
  '/api/student-imports/{id}/email-retries',
  '/api/ojt-coordinations/{id}/decision',
]) delete swaggerSpec.paths[path];
