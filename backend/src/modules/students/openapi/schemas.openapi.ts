/**
 * @swagger
 * {
 *   "components": {
 *     "schemas": {
 *       "CourseResultImport": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "idempotencyKey": {
 *             "type": "string",
 *             "maxLength": 100
 *           },
 *           "sourceName": {
 *             "type": "string",
 *             "maxLength": 150,
 *             "nullable": true
 *           },
 *           "rows": {
 *             "type": "array",
 *             "minItems": 1,
 *             "maxItems": 1000,
 *             "items": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "properties": {
 *                 "studentCode": {
 *                   "type": "string",
 *                   "maxLength": 20
 *                 },
 *                 "courseCode": {
 *                   "type": "string",
 *                   "maxLength": 20
 *                 },
 *                 "academicPeriodId": {
 *                   "type": "integer",
 *                   "minimum": 1
 *                 },
 *                 "attemptNumber": {
 *                   "type": "integer",
 *                   "minimum": 1,
 *                   "maximum": 100,
 *                   "default": 1
 *                 },
 *                 "status": {
 *                   "type": "string",
 *                   "enum": [
 *                     "PASSED",
 *                     "FAILED",
 *                     "IN_PROGRESS",
 *                     "WITHDRAWN",
 *                     "RECOGNIZED"
 *                   ]
 *                 },
 *                 "score": {
 *                   "type": "number",
 *                   "minimum": 0,
 *                   "maximum": 10,
 *                   "nullable": true
 *                 },
 *                 "gradePoints": {
 *                   "type": "number",
 *                   "minimum": 0,
 *                   "maximum": 4,
 *                   "nullable": true
 *                 },
 *                 "grade": {
 *                   "type": "string",
 *                   "maxLength": 2,
 *                   "nullable": true
 *                 },
 *                 "sourceReference": {
 *                   "type": "string",
 *                   "maxLength": 200,
 *                   "nullable": true
 *                 }
 *               },
 *               "required": [
 *                 "studentCode",
 *                 "courseCode",
 *                 "academicPeriodId",
 *                 "status"
 *               ]
 *             }
 *           }
 *         },
 *         "required": [
 *           "idempotencyKey",
 *           "rows"
 *         ]
 *       },
 *       "StudentProfilePatch": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "fullName": {
 *             "type": "string",
 *             "maxLength": 100
 *           },
 *           "phone": {
 *             "type": "string",
 *             "maxLength": 20,
 *             "nullable": true
 *           },
 *           "status": {
 *             "type": "string",
 *             "enum": [
 *               "ACTIVE",
 *               "INACTIVE",
 *               "SUSPENDED",
 *               "GRADUATED",
 *               "DROPPED_OUT"
 *             ]
 *           },
 *           "programId": {
 *             "type": "integer",
 *             "minimum": 1,
 *             "nullable": true
 *           },
 *           "reason": {
 *             "type": "string",
 *             "maxLength": 2000
 *           }
 *         },
 *         "required": [
 *           "reason"
 *         ]
 *       },
 *       "CourseResultPatch": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "academicPeriodId": {
 *             "type": "integer",
 *             "minimum": 1
 *           },
 *           "attemptNumber": {
 *             "type": "integer",
 *             "minimum": 1,
 *             "maximum": 100,
 *             "default": 1
 *           },
 *           "status": {
 *             "type": "string",
 *             "enum": [
 *               "PASSED",
 *               "FAILED",
 *               "IN_PROGRESS",
 *               "WITHDRAWN",
 *               "RECOGNIZED"
 *             ]
 *           },
 *           "score": {
 *             "type": "number",
 *             "minimum": 0,
 *             "maximum": 10,
 *             "nullable": true
 *           },
 *           "gradePoints": {
 *             "type": "number",
 *             "minimum": 0,
 *             "maximum": 4,
 *             "nullable": true
 *           },
 *           "grade": {
 *             "type": "string",
 *             "maxLength": 2,
 *             "nullable": true
 *           },
 *           "sourceReference": {
 *             "type": "string",
 *             "maxLength": 200,
 *             "nullable": true
 *           },
 *           "courseId": {
 *             "type": "integer",
 *             "minimum": 1
 *           },
 *           "reason": {
 *             "type": "string",
 *             "maxLength": 2000
 *           }
 *         },
 *         "required": [
 *           "reason"
 *         ]
 *       }
 *     }
 *   }
 * }
 */
export const schemasOpenApi = true;
