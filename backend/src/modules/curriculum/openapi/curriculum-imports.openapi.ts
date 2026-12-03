/**
 * @swagger
 * {
 *   "paths": {
 *     "/api/curriculum-imports/preview": {
 *       "post": {
 *         "tags": [
 *           "Curriculum management"
 *         ],
 *         "summary": "Validate full JSON frame without writes",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [],
 *         "responses": {
 *           "200": {
 *             "description": "Success"
 *           },
 *           "201": {
 *             "description": "Created"
 *           },
 *           "400": {
 *             "description": "Invalid JSON/reference/rule"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "403": {
 *             "description": "ADMIN / ACADEMIC only"
 *           },
 *           "404": {
 *             "description": "Record not found"
 *           },
 *           "409": {
 *             "description": "Version conflict, published/in-use curriculum, or reference conflict"
 *           },
 *           "422": {
 *             "description": "Publication rejected; inspect data.issues"
 *           }
 *         },
 *         "requestBody": {
 *           "required": true,
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/CurriculumImport"
 *               }
 *             }
 *           }
 *         }
 *       }
 *     },
 *     "/api/curriculum-imports/commit": {
 *       "post": {
 *         "tags": [
 *           "Curriculum management"
 *         ],
 *         "summary": "Import a new draft version atomically with history",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [],
 *         "responses": {
 *           "200": {
 *             "description": "Success"
 *           },
 *           "201": {
 *             "description": "Created"
 *           },
 *           "400": {
 *             "description": "Invalid JSON/reference/rule"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "403": {
 *             "description": "ADMIN / ACADEMIC only"
 *           },
 *           "404": {
 *             "description": "Record not found"
 *           },
 *           "409": {
 *             "description": "Version conflict, published/in-use curriculum, or reference conflict"
 *           },
 *           "422": {
 *             "description": "Publication rejected; inspect data.issues"
 *           }
 *         },
 *         "requestBody": {
 *           "required": true,
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/CurriculumImport"
 *               }
 *             }
 *           }
 *         }
 *       }
 *     }
 *   }
 * }
 */
export const curriculum_importsOpenApi = true;
