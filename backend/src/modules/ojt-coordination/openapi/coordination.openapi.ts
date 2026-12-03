/**
 * @swagger
 * {
 *   "paths": {
 *     "/api/ojt-coordinations": {
 *       "get": {
 *         "tags": [
 *           "QHDN core"
 *         ],
 *         "summary": "List ojt-coordinations",
 *         "description": "Roles: ADMIN / OJT_COORD. ENTERPRISE uses the dedicated Enterprise APIs. All writes require reason and are audited.",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [
 *           {
 *             "in": "query",
 *             "name": "page",
 *             "required": false,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "limit",
 *             "required": false,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "maximum": 100
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "search",
 *             "required": false,
 *             "schema": {
 *               "type": "string",
 *               "maxLength": 100
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "status",
 *             "required": false,
 *             "schema": {
 *               "type": "string",
 *               "enum": [
 *                 "PENDING",
 *                 "ACCEPTED",
 *                 "REJECTED"
 *               ]
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "companyId",
 *             "required": false,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "ojtSemesterId",
 *             "required": false,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "studentId",
 *             "required": false,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "positionId",
 *             "required": false,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "registrationId",
 *             "required": false,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "decision",
 *             "required": false,
 *             "schema": {
 *               "type": "string",
 *               "enum": [
 *                 "PENDING",
 *                 "ACCEPTED",
 *                 "REJECTED"
 *               ]
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "coordinationId",
 *             "required": false,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "maximum": 2147483647
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "historyPage",
 *             "required": false,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "maximum": 2147483647
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "historyLimit",
 *             "required": false,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "maximum": 100
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "coordinationPage",
 *             "required": false,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "maximum": 2147483647
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "coordinationLimit",
 *             "required": false,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "maximum": 100
 *             }
 *           }
 *         ],
 *         "responses": {
 *           "200": {
 *             "description": "Success: {success:true,data:...}",
 *             "content": {
 *               "application/json": {
 *                 "schema": {
 *                   "type": "object",
 *                   "properties": {
 *                     "success": {
 *                       "type": "boolean"
 *                     },
 *                     "data": {
 *                       "type": "object"
 *                     }
 *                   }
 *                 }
 *               }
 *             }
 *           },
 *           "400": {
 *             "description": "Invalid body/query"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "403": {
 *             "description": "Role or enterprise scope denied"
 *           },
 *           "404": {
 *             "description": "Record not found"
 *           },
 *           "409": {
 *             "description": "Duplicate, invalid workflow transition, full capacity or confirmed result lock"
 *           }
 *         }
 *       },
 *       "post": {
 *         "tags": [
 *           "QHDN core"
 *         ],
 *         "summary": "Send a handed-off registration to an enterprise",
 *         "description": "Roles: ADMIN / OJT_COORD. Enterprise scope is derived from EnterpriseUsers, never from client input. All writes require reason and are audited.",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [],
 *         "responses": {
 *           "201": {
 *             "description": "Success: {success:true,data:...}",
 *             "content": {
 *               "application/json": {
 *                 "schema": {
 *                   "type": "object",
 *                   "properties": {
 *                     "success": {
 *                       "type": "boolean"
 *                     },
 *                     "data": {
 *                       "type": "object"
 *                     }
 *                   }
 *                 }
 *               }
 *             }
 *           },
 *           "400": {
 *             "description": "Invalid body/query"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "403": {
 *             "description": "Role or enterprise scope denied"
 *           },
 *           "404": {
 *             "description": "Record not found"
 *           },
 *           "409": {
 *             "description": "Duplicate, invalid workflow transition, full capacity or confirmed result lock"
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
 *                   "registrationId": {
 *                     "type": "integer",
 *                     "minimum": 1
 *                   },
 *                   "positionId": {
 *                     "type": "integer",
 *                     "minimum": 1
 *                   },
 *                   "reason": {
 *                     "type": "string",
 *                     "maxLength": 2000
 *                   },
 *                   "idempotencyKey": {
 *                     "type": "string",
 *                     "maxLength": 100
 *                   }
 *                 },
 *                 "required": [
 *                   "registrationId",
 *                   "positionId",
 *                   "reason",
 *                   "idempotencyKey"
 *                 ]
 *               }
 *             }
 *           }
 *         }
 *       }
 *     },
 *     "/api/ojt-coordinations/{id}/decision": {
 *       "post": {
 *         "tags": [
 *           "QHDN core"
 *         ],
 *         "summary": "Enterprise accepts or rejects its latest coordination",
 *         "description": "Roles: ADMIN / OJT_COORD may enter on behalf with audit. ENTERPRISE uses the dedicated Enterprise APIs. All writes require reason and are audited.",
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
 *           "200": {
 *             "description": "Success: {success:true,data:...}",
 *             "content": {
 *               "application/json": {
 *                 "schema": {
 *                   "type": "object",
 *                   "properties": {
 *                     "success": {
 *                       "type": "boolean"
 *                     },
 *                     "data": {
 *                       "type": "object"
 *                     }
 *                   }
 *                 }
 *               }
 *             }
 *           },
 *           "400": {
 *             "description": "Invalid body/query"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "403": {
 *             "description": "Role or enterprise scope denied"
 *           },
 *           "404": {
 *             "description": "Record not found"
 *           },
 *           "409": {
 *             "description": "Duplicate, invalid workflow transition, full capacity or confirmed result lock"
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
 *                   "decision": {
 *                     "type": "string",
 *                     "enum": [
 *                       "ACCEPTED",
 *                       "REJECTED"
 *                     ]
 *                   },
 *                   "reason": {
 *                     "type": "string",
 *                     "maxLength": 2000
 *                   }
 *                 },
 *                 "required": [
 *                   "decision",
 *                   "reason"
 *                 ]
 *               }
 *             }
 *           }
 *         }
 *       }
 *     },
 *     "/api/ojt-coordinations/{id}/reassign": {
 *       "post": {
 *         "tags": [
 *           "QHDN core"
 *         ],
 *         "summary": "Reassign a rejected latest coordination to another position",
 *         "description": "Roles: ADMIN / OJT_COORD. Enterprise scope is derived from EnterpriseUsers, never from client input. All writes require reason and are audited.",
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
 *             "description": "Success: {success:true,data:...}",
 *             "content": {
 *               "application/json": {
 *                 "schema": {
 *                   "type": "object",
 *                   "properties": {
 *                     "success": {
 *                       "type": "boolean"
 *                     },
 *                     "data": {
 *                       "type": "object"
 *                     }
 *                   }
 *                 }
 *               }
 *             }
 *           },
 *           "400": {
 *             "description": "Invalid body/query"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "403": {
 *             "description": "Role or enterprise scope denied"
 *           },
 *           "404": {
 *             "description": "Record not found"
 *           },
 *           "409": {
 *             "description": "Duplicate, invalid workflow transition, full capacity or confirmed result lock"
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
 *                   "positionId": {
 *                     "type": "integer",
 *                     "minimum": 1
 *                   },
 *                   "reason": {
 *                     "type": "string",
 *                     "maxLength": 2000
 *                   },
 *                   "idempotencyKey": {
 *                     "type": "string",
 *                     "maxLength": 100
 *                   }
 *                 },
 *                 "required": [
 *                   "positionId",
 *                   "reason",
 *                   "idempotencyKey"
 *                 ]
 *               }
 *             }
 *           }
 *         }
 *       }
 *     }
 *   }
 * }
 */
export const coordinationOpenApi = true;
