/**
 * @swagger
 * {
 *   "components": {
 *     "schemas": {
 *       "CurriculumCreate": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "code": {
 *             "type": "string",
 *             "maxLength": 100
 *           },
 *           "name": {
 *             "type": "string",
 *             "maxLength": 200
 *           },
 *           "version": {
 *             "type": "string",
 *             "maxLength": 10
 *           },
 *           "majorId": {
 *             "type": "integer",
 *             "minimum": 1
 *           },
 *           "totalCredits": {
 *             "type": "number",
 *             "minimum": 0,
 *             "maximum": 9999.99,
 *             "exclusiveMinimum": true
 *           },
 *           "effectiveYear": {
 *             "type": "integer",
 *             "minimum": 1900,
 *             "maximum": 2200
 *           },
 *           "gpaScale": {
 *             "type": "integer",
 *             "enum": [
 *               4,
 *               10
 *             ]
 *           }
 *         },
 *         "required": [
 *           "code",
 *           "name",
 *           "version",
 *           "majorId",
 *           "totalCredits",
 *           "effectiveYear",
 *           "gpaScale"
 *         ]
 *       },
 *       "CurriculumPatch": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "code": {
 *             "type": "string",
 *             "maxLength": 100
 *           },
 *           "name": {
 *             "type": "string",
 *             "maxLength": 200
 *           },
 *           "version": {
 *             "type": "string",
 *             "maxLength": 10
 *           },
 *           "majorId": {
 *             "type": "integer",
 *             "minimum": 1
 *           },
 *           "totalCredits": {
 *             "type": "number",
 *             "minimum": 0,
 *             "maximum": 9999.99,
 *             "exclusiveMinimum": true
 *           },
 *           "effectiveYear": {
 *             "type": "integer",
 *             "minimum": 1900,
 *             "maximum": 2200
 *           },
 *           "gpaScale": {
 *             "type": "integer",
 *             "enum": [
 *               4,
 *               10
 *             ]
 *           }
 *         },
 *         "required": []
 *       },
 *       "MajorCreate": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "code": {
 *             "type": "string",
 *             "maxLength": 20
 *           },
 *           "name": {
 *             "type": "string",
 *             "maxLength": 200
 *           },
 *           "parentMajorId": {
 *             "type": "integer",
 *             "minimum": 1
 *           }
 *         },
 *         "required": [
 *           "code",
 *           "name",
 *           "parentMajorId"
 *         ]
 *       },
 *       "CourseCreate": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "code": {
 *             "type": "string",
 *             "maxLength": 20
 *           },
 *           "name": {
 *             "type": "string",
 *             "maxLength": 200
 *           },
 *           "defaultCredits": {
 *             "type": "number",
 *             "minimum": 0,
 *             "maximum": 9999.99,
 *             "nullable": true
 *           },
 *           "isOjtPrerequisite": {
 *             "type": "boolean"
 *           }
 *         },
 *         "required": [
 *           "code",
 *           "name"
 *         ]
 *       },
 *       "CoursePatch": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "code": {
 *             "type": "string",
 *             "maxLength": 20
 *           },
 *           "name": {
 *             "type": "string",
 *             "maxLength": 200
 *           },
 *           "defaultCredits": {
 *             "type": "number",
 *             "minimum": 0,
 *             "maximum": 9999.99,
 *             "nullable": true
 *           },
 *           "isOjtPrerequisite": {
 *             "type": "boolean"
 *           }
 *         },
 *         "required": []
 *       },
 *       "CurriculumCourses": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "courses": {
 *             "type": "array",
 *             "items": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "properties": {
 *                 "courseId": {
 *                   "type": "integer",
 *                   "minimum": 1
 *                 },
 *                 "courseCode": {
 *                   "type": "string",
 *                   "maxLength": 20
 *                 },
 *                 "credits": {
 *                   "type": "number",
 *                   "minimum": 0,
 *                   "maximum": 9999.99
 *                 },
 *                 "semester": {
 *                   "type": "integer",
 *                   "minimum": 0,
 *                   "maximum": 20
 *                 },
 *                 "isRequired": {
 *                   "type": "boolean"
 *                 },
 *                 "entryKind": {
 *                   "type": "string",
 *                   "enum": [
 *                     "COURSE",
 *                     "COMBO_SLOT",
 *                     "ELECTIVE_SLOT"
 *                   ],
 *                   "default": "COURSE"
 *                 },
 *                 "prerequisiteText": {
 *                   "type": "string",
 *                   "maxLength": 10000,
 *                   "nullable": true
 *                 }
 *               },
 *               "required": [
 *                 "credits",
 *                 "semester",
 *                 "isRequired"
 *               ],
 *               "description": "Provide exactly one of courseId or courseCode."
 *             },
 *             "maxItems": 500
 *           }
 *         },
 *         "required": [
 *           "courses"
 *         ]
 *       },
 *       "CurriculumPrerequisites": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "prerequisites": {
 *             "type": "array",
 *             "items": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "properties": {
 *                 "courseId": {
 *                   "type": "integer",
 *                   "minimum": 1
 *                 },
 *                 "groupCode": {
 *                   "type": "string",
 *                   "maxLength": 50
 *                 },
 *                 "minimumPassed": {
 *                   "type": "integer",
 *                   "minimum": 1
 *                 },
 *                 "prerequisiteCourseIds": {
 *                   "type": "array",
 *                   "items": {
 *                     "type": "integer",
 *                     "minimum": 1
 *                   },
 *                   "maxItems": 500
 *                 }
 *               },
 *               "required": [
 *                 "courseId",
 *                 "groupCode",
 *                 "minimumPassed",
 *                 "prerequisiteCourseIds"
 *               ]
 *             },
 *             "maxItems": 1000
 *           }
 *         },
 *         "required": [
 *           "prerequisites"
 *         ]
 *       },
 *       "CurriculumEquivalences": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "equivalences": {
 *             "type": "array",
 *             "items": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "properties": {
 *                 "sourceCourseId": {
 *                   "type": "integer",
 *                   "minimum": 1
 *                 },
 *                 "targetCourseId": {
 *                   "type": "integer",
 *                   "minimum": 1
 *                 },
 *                 "reason": {
 *                   "type": "string",
 *                   "maxLength": 2000
 *                 }
 *               },
 *               "required": [
 *                 "sourceCourseId",
 *                 "targetCourseId",
 *                 "reason"
 *               ]
 *             },
 *             "maxItems": 500
 *           }
 *         },
 *         "required": [
 *           "equivalences"
 *         ]
 *       },
 *       "ComboCreate": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "code": {
 *             "type": "string",
 *             "maxLength": 50
 *           },
 *           "name": {
 *             "type": "string",
 *             "maxLength": 200
 *           },
 *           "selectionGroup": {
 *             "type": "string",
 *             "maxLength": 50,
 *             "nullable": true
 *           },
 *           "note": {
 *             "type": "string",
 *             "maxLength": 2000,
 *             "nullable": true
 *           }
 *         },
 *         "required": [
 *           "code",
 *           "name"
 *         ]
 *       },
 *       "ComboCourses": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "courses": {
 *             "type": "array",
 *             "items": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "properties": {
 *                 "courseId": {
 *                   "type": "integer",
 *                   "minimum": 1
 *                 },
 *                 "courseCode": {
 *                   "type": "string",
 *                   "maxLength": 20
 *                 },
 *                 "credits": {
 *                   "type": "number",
 *                   "minimum": 0,
 *                   "maximum": 9999.99
 *                 },
 *                 "semester": {
 *                   "type": "integer",
 *                   "minimum": 0,
 *                   "maximum": 20
 *                 },
 *                 "prerequisiteText": {
 *                   "type": "string",
 *                   "maxLength": 10000,
 *                   "nullable": true
 *                 },
 *                 "note": {
 *                   "type": "string",
 *                   "maxLength": 2000,
 *                   "nullable": true
 *                 },
 *                 "slotCourseIds": {
 *                   "type": "array",
 *                   "items": {
 *                     "type": "integer",
 *                     "minimum": 1
 *                   },
 *                   "maxItems": 100
 *                 }
 *               },
 *               "required": [
 *                 "credits",
 *                 "semester",
 *                 "slotCourseIds"
 *               ],
 *               "description": "Provide exactly one of courseId or courseCode; slot IDs are global CourseIDs for placeholders in this curriculum."
 *             },
 *             "maxItems": 500
 *           },
 *           "choiceGroups": {
 *             "type": "array",
 *             "items": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "properties": {
 *                 "code": {
 *                   "type": "string",
 *                   "maxLength": 50
 *                 },
 *                 "minCourses": {
 *                   "type": "integer",
 *                   "minimum": 0
 *                 },
 *                 "maxCourses": {
 *                   "type": "integer",
 *                   "minimum": 0
 *                 },
 *                 "courseIds": {
 *                   "type": "array",
 *                   "items": {
 *                     "type": "integer",
 *                     "minimum": 1
 *                   },
 *                   "maxItems": 500
 *                 }
 *               },
 *               "required": [
 *                 "code",
 *                 "minCourses",
 *                 "maxCourses",
 *                 "courseIds"
 *               ]
 *             },
 *             "maxItems": 500
 *           }
 *         },
 *         "required": [
 *           "courses",
 *           "choiceGroups"
 *         ]
 *       },
 *       "CurriculumPublish": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "reason": {
 *             "type": "string",
 *             "maxLength": 2000
 *           }
 *         },
 *         "required": [
 *           "reason"
 *         ]
 *       },
 *       "CurriculumImport": {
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
 *           "curriculum": {
 *             "type": "object",
 *             "additionalProperties": false,
 *             "properties": {
 *               "code": {
 *                 "type": "string",
 *                 "maxLength": 100
 *               },
 *               "name": {
 *                 "type": "string",
 *                 "maxLength": 200
 *               },
 *               "version": {
 *                 "type": "string",
 *                 "maxLength": 10
 *               },
 *               "majorId": {
 *                 "type": "integer",
 *                 "minimum": 1
 *               },
 *               "totalCredits": {
 *                 "type": "number",
 *                 "minimum": 0,
 *                 "maximum": 9999.99,
 *                 "exclusiveMinimum": true
 *               },
 *               "eligibilityCredits": {
 *                 "type": "number",
 *                 "minimum": 0,
 *                 "maximum": 9999.99,
 *                 "exclusiveMinimum": true,
 *                 "description": "Minimum credits required for OJT eligibility, stored in ProgramEligibilityCredits."
 *               },
 *               "ojtPassScore": {
 *                 "type": "number",
 *                 "minimum": 0,
 *                 "maximum": 10,
 *                 "description": "Minimum enterprise evaluation score for passing OJT in this curriculum."
 *               },
 *               "effectiveYear": {
 *                 "type": "integer",
 *                 "minimum": 1900,
 *                 "maximum": 2200
 *               },
 *               "gpaScale": {
 *                 "type": "integer",
 *                 "enum": [
 *                   4,
 *                   10
 *                 ]
 *               }
 *             },
 *             "required": [
 *               "code",
 *               "name",
 *               "version",
 *               "majorId",
 *               "totalCredits",
 *               "eligibilityCredits",
 *               "ojtPassScore",
 *               "effectiveYear",
 *               "gpaScale"
 *             ]
 *           },
 *           "courses": {
 *             "type": "array",
 *             "items": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "properties": {
 *                 "courseId": {
 *                   "type": "integer",
 *                   "minimum": 1
 *                 },
 *                 "courseCode": {
 *                   "type": "string",
 *                   "maxLength": 20
 *                 },
 *                 "credits": {
 *                   "type": "number",
 *                   "minimum": 0,
 *                   "maximum": 9999.99
 *                 },
 *                 "semester": {
 *                   "type": "integer",
 *                   "minimum": 0,
 *                   "maximum": 20
 *                 },
 *                 "isRequired": {
 *                   "type": "boolean"
 *                 },
 *                 "entryKind": {
 *                   "type": "string",
 *                   "enum": [
 *                     "COURSE",
 *                     "COMBO_SLOT",
 *                     "ELECTIVE_SLOT"
 *                   ],
 *                   "default": "COURSE"
 *                 },
 *                 "prerequisiteText": {
 *                   "type": "string",
 *                   "maxLength": 10000,
 *                   "nullable": true
 *                 }
 *               },
 *               "required": [
 *                 "credits",
 *                 "semester",
 *                 "isRequired"
 *               ],
 *               "description": "Provide exactly one of courseId or courseCode."
 *             },
 *             "maxItems": 500
 *           },
 *           "prerequisites": {
 *             "type": "array",
 *             "items": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "properties": {
 *                 "courseId": {
 *                   "type": "integer",
 *                   "minimum": 1
 *                 },
 *                 "groupCode": {
 *                   "type": "string",
 *                   "maxLength": 50
 *                 },
 *                 "minimumPassed": {
 *                   "type": "integer",
 *                   "minimum": 1
 *                 },
 *                 "prerequisiteCourseIds": {
 *                   "type": "array",
 *                   "items": {
 *                     "type": "integer",
 *                     "minimum": 1
 *                   },
 *                   "maxItems": 500
 *                 }
 *               },
 *               "required": [
 *                 "courseId",
 *                 "groupCode",
 *                 "minimumPassed",
 *                 "prerequisiteCourseIds"
 *               ]
 *             },
 *             "maxItems": 1000
 *           },
 *           "combos": {
 *             "type": "array",
 *             "items": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "properties": {
 *                 "code": {
 *                   "type": "string",
 *                   "maxLength": 50
 *                 },
 *                 "name": {
 *                   "type": "string",
 *                   "maxLength": 200
 *                 },
 *                 "selectionGroup": {
 *                   "type": "string",
 *                   "maxLength": 50,
 *                   "nullable": true
 *                 },
 *                 "note": {
 *                   "type": "string",
 *                   "maxLength": 2000,
 *                   "nullable": true
 *                 },
 *                 "courses": {
 *                   "type": "array",
 *                   "items": {
 *                     "type": "object",
 *                     "additionalProperties": false,
 *                     "properties": {
 *                       "courseId": {
 *                         "type": "integer",
 *                         "minimum": 1
 *                       },
 *                       "courseCode": {
 *                         "type": "string",
 *                         "maxLength": 20
 *                       },
 *                       "credits": {
 *                         "type": "number",
 *                         "minimum": 0,
 *                         "maximum": 9999.99
 *                       },
 *                       "semester": {
 *                         "type": "integer",
 *                         "minimum": 0,
 *                         "maximum": 20
 *                       },
 *                       "prerequisiteText": {
 *                         "type": "string",
 *                         "maxLength": 10000,
 *                         "nullable": true
 *                       },
 *                       "note": {
 *                         "type": "string",
 *                         "maxLength": 2000,
 *                         "nullable": true
 *                       },
 *                       "slotCourseIds": {
 *                         "type": "array",
 *                         "items": {
 *                           "type": "integer",
 *                           "minimum": 1
 *                         },
 *                         "maxItems": 100
 *                       }
 *                     },
 *                     "required": [
 *                       "credits",
 *                       "semester",
 *                       "slotCourseIds"
 *                     ],
 *                     "description": "Provide exactly one of courseId or courseCode; slot IDs are global CourseIDs for placeholders in this curriculum."
 *                   },
 *                   "maxItems": 500
 *                 },
 *                 "choiceGroups": {
 *                   "type": "array",
 *                   "items": {
 *                     "type": "object",
 *                     "additionalProperties": false,
 *                     "properties": {
 *                       "code": {
 *                         "type": "string",
 *                         "maxLength": 50
 *                       },
 *                       "minCourses": {
 *                         "type": "integer",
 *                         "minimum": 0
 *                       },
 *                       "maxCourses": {
 *                         "type": "integer",
 *                         "minimum": 0
 *                       },
 *                       "courseIds": {
 *                         "type": "array",
 *                         "items": {
 *                           "type": "integer",
 *                           "minimum": 1
 *                         },
 *                         "maxItems": 500
 *                       }
 *                     },
 *                     "required": [
 *                       "code",
 *                       "minCourses",
 *                       "maxCourses",
 *                       "courseIds"
 *                     ]
 *                   },
 *                   "maxItems": 500
 *                 }
 *               },
 *               "required": [
 *                 "code",
 *                 "name",
 *                 "courses",
 *                 "choiceGroups"
 *               ]
 *             },
 *             "maxItems": 100
 *           },
 *           "equivalences": {
 *             "type": "array",
 *             "items": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "properties": {
 *                 "sourceCourseId": {
 *                   "type": "integer",
 *                   "minimum": 1
 *                 },
 *                 "targetCourseId": {
 *                   "type": "integer",
 *                   "minimum": 1
 *                 },
 *                 "reason": {
 *                   "type": "string",
 *                   "maxLength": 2000
 *                 }
 *               },
 *               "required": [
 *                 "sourceCourseId",
 *                 "targetCourseId",
 *                 "reason"
 *               ]
 *             },
 *             "maxItems": 500
 *           }
 *         },
 *         "required": [
 *           "idempotencyKey",
 *           "curriculum",
 *           "courses",
 *           "prerequisites",
 *           "combos",
 *           "equivalences"
 *         ]
 *       }
 *     }
 *   }
 * }
 */
export const schemasOpenApi = true;
