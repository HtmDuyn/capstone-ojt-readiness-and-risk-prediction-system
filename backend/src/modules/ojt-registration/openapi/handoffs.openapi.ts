/**
 * @swagger
 * {
 *   "paths": {
 *     "/api/ojt-semesters/{id}/eligible-student-handoffs": {
 *       "post": {
 *         "tags": [
 *           "OJT registration and handoff"
 *         ],
 *         "summary": "Atomically hand off approved applications with current confirmed eligibility to OJT_COORD",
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
 *           }
 *         ],
 *         "responses": {
 *           "201": {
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
 *         },
 *         "requestBody": {
 *           "required": true,
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "type": "object",
 *                 "additionalProperties": false,
 *                 "properties": {
 *                   "registrationIds": {
 *                     "type": "array",
 *                     "items": {
 *                       "type": "integer",
 *                       "minimum": 1
 *                     },
 *                     "minItems": 1,
 *                     "maxItems": 1000,
 *                     "uniqueItems": true
 *                   },
 *                   "idempotencyKey": {
 *                     "type": "string",
 *                     "maxLength": 100
 *                   },
 *                   "reason": {
 *                     "type": "string",
 *                     "maxLength": 2000
 *                   }
 *                 },
 *                 "required": [
 *                   "idempotencyKey",
 *                   "reason"
 *                 ]
 *               }
 *             }
 *           }
 *         }
 *       },
 *       "get": {
 *         "tags": [
 *           "OJT registration and handoff"
 *         ],
 *         "summary": "Academic/QHDN handoff batch history",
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
export const handoffsOpenApi = true;
