import './config/env';
import { refreshStudentSemesters } from './modules/students/profiles/student-semester.repository';
import { writeTransaction } from './database/write-transaction';
import app from './app';
import { closeDatabaseConnection,testDatabaseConnection } from './config/database';
import { logger } from './config/logger';
import { startEligibilityWorker } from './jobs/eligibility';
import { startProvisioningJobs } from './jobs/provisioning';
import { startRecruitmentWorker } from './jobs/recruitment';
import { startRecruitmentExtractionWorker } from './jobs/recruitment-extraction';
import { startEnterpriseRecruitmentWorker } from './modules/enterprise/recruitment/enterprise-recruitment.worker';
import { startAdvisoryWorker } from './modules/student-portal/advisory/advisory.service';

const port =
  Number(
    process.env.PORT ||
      3000,
  );

const baseUrl =
  `http://localhost:${port}`;

const startServer =
  async (): Promise<void> => {
    try {
      const databaseCheckStartedAt = performance.now();
      await testDatabaseConnection();
      await writeTransaction(client=>refreshStudentSemesters(client),undefined,{advisoryLock:'academic-calendar'});
      const databaseCheckMs = Math.round(performance.now() - databaseCheckStartedAt);
      const stopExtraction = startRecruitmentExtractionWorker();
      const stopRecruitment = startRecruitmentWorker();
      const stopEnterpriseRecruitment = startEnterpriseRecruitmentWorker();
      const stopAdvisories = process.env.ADVISORY_WORKER_ENABLED !== 'false' ? startAdvisoryWorker() : () => {};
      const stopEligibility = process.env.ELIGIBILITY_WORKER_ENABLED !== 'false' ? startEligibilityWorker() : () => {};
      const stopJobs = process.env.PROVISIONING_JOBS_ENABLED !== 'false' ? startProvisioningJobs() : () => {};
      if (process.env.PROVISIONING_JOBS_ENABLED === 'false') logger.warn('Email delivery and deadline reminders are disabled: PROVISIONING_JOBS_ENABLED=false.');
      if (process.env.ADVISORY_WORKER_ENABLED === 'false') logger.warn('Scheduled academic notifications are disabled: ADVISORY_WORKER_ENABLED=false.');

      const server =
        app.listen(
          port,
          "0.0.0.0",
          () => {
            logger.info(
              "OJT Backend is running",
              {
                startupMs: Math.round(process.uptime() * 1000),
                databaseCheckMs,
              },
            );

            logger.info(
              `Base URL: ${baseUrl}`,
            );

            logger.info(
              `Login API: ${baseUrl}/api/auth/login`,
            );

            logger.info(
              `Swagger docs: ${baseUrl}/api-docs`,
            );
          },
        );

      const shutdown =
        async () => {
          stopJobs();
          stopExtraction();
          stopRecruitment();
          stopEnterpriseRecruitment();
          stopAdvisories();
          stopEligibility();
          logger.info(
            "Shutting down server...",
          );

          server.close(
            async () => {
              await closeDatabaseConnection();

              process.exit(0);
            },
          );
        };

      process.on(
        "SIGTERM",
        shutdown,
      );

      process.on(
        "SIGINT",
        shutdown,
      );
    } catch (error) {
      logger.error(
        "Unable to start backend:",
        error instanceof Error
          ? error.message
          : error,
      );

      process.exit(1);
    }
  };

void startServer();
