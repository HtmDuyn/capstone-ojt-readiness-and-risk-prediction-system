/**
 * @swagger
 * {
 *   "paths": {
 *     "/api/ojt-semesters/{id}/students": {
 *       "get": {
 *         "tags": [
 *           "OJT registration and handoff"
 *         ],
 *         "summary": "Track applications and enterprise/assignment states; stored eligibility is not rechecked by this listing",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [
 *           {
 *             "in": "path",
 *             "name": "id",
 *             "required": true,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "programId",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "cohortId",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "groupCode",
 *             "schema": {
 *               "type": "string"
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "registrationStatus",
 *             "schema": {
 *               "type": "string"
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "search",
 *             "schema": {
 *               "type": "string"
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "page",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "limit",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "name": "enterpriseId",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             },
 *             "in": "query",
 *             "required": false,
 *             "description": "Filters the latest coordination and its assignment; QHDN remains restricted to handed-off students."
 *           },
 *           {
 *             "name": "coordinationStatus",
 *             "schema": {
 *               "type": "string",
 *               "enum": [
 *                 "NOT_COORDINATED",
 *                 "PENDING",
 *                 "ACCEPTED",
 *                 "REJECTED"
 *               ]
 *             },
 *             "in": "query",
 *             "required": false,
 *             "description": "Filters the latest coordination and its assignment; QHDN remains restricted to handed-off students."
 *           },
 *           {
 *             "name": "assignmentStatus",
 *             "schema": {
 *               "type": "string",
 *               "enum": [
 *                 "UNASSIGNED",
 *                 "ASSIGNED",
 *                 "ACTIVE",
 *                 "IN_PROGRESS",
 *                 "COMPLETED",
 *                 "CANCELLED",
 *                 "CANCELED",
 *                 "FAILED"
 *               ]
 *             },
 *             "in": "query",
 *             "required": false,
 *             "description": "Filters the latest coordination and its assignment; QHDN remains restricted to handed-off students."
 *           }
 *         ],
 *         "responses": {
 *           "200": {
 *             "description": "Success: {success:true,data:...}"
 *           },
 *           "400": {
 *             "description": "Invalid input"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "403": {
 *             "description": "Fixed role, ownership or window scope violation"
 *           },
 *           "404": {
 *             "description": "Record missing"
 *           },
 *           "409": {
 *             "description": "Invalid state, deadline, stale eligibility or replay conflict"
 *           },
 *           "422": {
 *             "description": "No eligible approved roster or handoff too large"
 *           }
 *         }
 *       }
 *     }
 *   }
 * }
 */
export const semester_studentsOpenApi = true;
