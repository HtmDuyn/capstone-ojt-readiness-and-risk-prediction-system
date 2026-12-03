/**
 * @swagger
 * {
 *   "paths": {
 *     "/api/courses": {
 *       "get": {
 *         "tags": [
 *           "Curriculum management"
 *         ],
 *         "summary": "List courses",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [
 *           {
 *             "name": "page",
 *             "in": "query",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "default": 1
 *             }
 *           },
 *           {
 *             "name": "limit",
 *             "in": "query",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "maximum": 100,
 *               "default": 20
 *             }
 *           },
 *           {
 *             "name": "search",
 *             "in": "query",
 *             "schema": {
 *               "type": "string",
 *               "maxLength": 100
 *             }
 *           }
 *         ],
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
 *         }
 *       }
 *     }
 *   }
 * }
 */
export const coursesOpenApi = true;
