/**
 * @swagger
 * {
 *   "paths": {
 *     "/api/qhdn/dashboard": {
 *       "get": {
 *         "tags": [
 *           "QHDN reports"
 *         ],
 *         "summary": "Tổng quan QHDN",
 *         "description": "ADMIN/OJT_COORD only. Handoff/student counters count registrations (one student per semester). Latest coordination is selected before applying company filter. Capacity excludes cancelled assignments but includes completed/failed. Available open capacity requires an active company.",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [
 *           {
 *             "name": "ojtSemesterId",
 *             "in": "query",
 *             "required": false,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             },
 *             "description": "OJT semester; omit to aggregate all semesters."
 *           },
 *           {
 *             "name": "companyId",
 *             "in": "query",
 *             "required": false,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             },
 *             "description": "EnterpriseID; omit for all partners. Dashboard cannot attribute students without coordination to a company."
 *           }
 *         ],
 *         "responses": {
 *           "200": {
 *             "description": "Success",
 *             "content": {
 *               "application/json": {
 *                 "schema": {
 *                   "type": "object",
 *                   "properties": {
 *                     "success": {
 *                       "type": "boolean"
 *                     },
 *                     "data": {
 *                       "type": "object",
 *                       "properties": {
 *                         "filters": {
 *                           "type": "object",
 *                           "properties": {
 *                             "ojtSemesterId": {
 *                               "type": "integer",
 *                               "minimum": 1,
 *                               "nullable": true
 *                             },
 *                             "companyId": {
 *                               "type": "integer",
 *                               "minimum": 1,
 *                               "nullable": true
 *                             }
 *                           }
 *                         },
 *                         "partners": {
 *                           "type": "object",
 *                           "properties": {
 *                             "total": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "active": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "inactive": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             }
 *                           }
 *                         },
 *                         "positions": {
 *                           "type": "object",
 *                           "properties": {
 *                             "total": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "open": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "totalCapacity": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "occupiedSlots": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "remainingSlots": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "openRemainingSlots": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             }
 *                           }
 *                         },
 *                         "students": {
 *                           "type": "object",
 *                           "properties": {
 *                             "handedOff": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "unallocated": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "notCoordinated": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "waitingForEnterprise": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "enterpriseRejected": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "acceptedAwaitingAssignment": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "assigned": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             }
 *                           }
 *                         },
 *                         "assignments": {
 *                           "type": "object",
 *                           "properties": {
 *                             "total": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "assigned": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "active": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "completed": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "failed": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "cancelled": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             }
 *                           }
 *                         },
 *                         "progress": {
 *                           "type": "object",
 *                           "description": "Distinct students per OJT semester. Submitted enterprise scores count immediately without academic transfer; cancelled assignments are excluded.",
 *                           "properties": {
 *                             "completed": {
 *                               "type": "integer",
 *                               "minimum": 0,
 *                               "description": "Students with a submitted overall score or a completed assignment."
 *                             },
 *                             "inProgress": {
 *                               "type": "integer",
 *                               "minimum": 0,
 *                               "description": "Students assigned/active without a completed assignment or submitted evaluation."
 *                             },
 *                             "evaluated": {
 *                               "type": "integer",
 *                               "minimum": 0,
 *                               "description": "Students with a submitted enterprise evaluation, including score zero."
 *                             }
 *                           }
 *                         },
 *                         "results": {
 *                           "type": "object",
 *                           "properties": {
 *                             "total": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "published": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             },
 *                             "unpublished": {
 *                               "type": "integer",
 *                               "minimum": 0
 *                             }
 *                           }
 *                         }
 *                       }
 *                     }
 *                   }
 *                 }
 *               }
 *             }
 *           },
 *           "400": {
 *             "description": "Invalid or unknown filters; export/dashboard reject pagination"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "403": {
 *             "description": "Role not permitted; ENTERPRISE/STUDENT/ACADEMIC cannot access QHDN reports"
 *           },
 *           "404": {
 *             "description": "Company or OJT semester not found"
 *           }
 *         }
 *       }
 *     }
 *   }
 * }
 */
export const dashboardOpenApi = true;
