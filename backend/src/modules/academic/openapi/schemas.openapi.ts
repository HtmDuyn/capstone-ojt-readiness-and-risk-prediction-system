/**
 * @swagger
 * {
 *   "components": {
 *     "schemas": {
 *       "AcademicYearCreate": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "required": [
 *           "yearCode"
 *         ],
 *         "properties": {
 *           "yearCode": {
 *             "type": "string",
 *             "pattern": "^\\d{4}-\\d{4}$",
 *             "example": "2026-2027"
 *           },
 *           "block10": {
 *             "type": "array",
 *             "maxItems": 3,
 *             "description": "Block 10 date ranges by semester.",
 *             "items": {
 *               "$ref": "#/components/schemas/AcademicYearCreate/properties/blocks/items"
 *             }
 *           },
 *           "blocks": {
 *             "type": "array",
 *             "minItems": 3,
 *             "maxItems": 3,
 *             "items": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "required": [
 *                 "term",
 *                 "startDate",
 *                 "endDate"
 *               ],
 *               "properties": {
 *                 "term": {
 *                   "type": "string",
 *                   "enum": [
 *                     "SPRING",
 *                     "SUMMER",
 *                     "FALL"
 *                   ]
 *                 },
 *                 "startDate": {
 *                   "type": "string",
 *                   "format": "date"
 *                 },
 *                 "endDate": {
 *                   "type": "string",
 *                   "format": "date"
 *                 }
 *               }
 *             }
 *           }
 *         },
 *         "example": {
 *           "yearCode": "2026-2027"
 *         }
 *       },
 *       "AcademicYearPatch": {
 *         "type": "object",
 *         "minProperties": 1,
 *         "additionalProperties": false,
 *         "properties": {
 *           "yearCode": {
 *             "type": "string",
 *             "maxLength": 20
 *           },
 *           "startDate": {
 *             "type": "string",
 *             "format": "date",
 *             "example": "2026-09-01"
 *           },
 *           "endDate": {
 *             "type": "string",
 *             "format": "date",
 *             "example": "2026-09-01"
 *           },
 *           "status": {
 *             "type": "string",
 *             "enum": [
 *               "PLANNED",
 *               "ACTIVE",
 *               "CLOSED",
 *               "ARCHIVED"
 *             ]
 *           }
 *         }
 *       },
 *       "AcademicPeriodCreate": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "academicYearId": {
 *             "type": "integer",
 *             "minimum": 1,
 *             "maximum": 2147483647
 *           },
 *           "periodCode": {
 *             "type": "string",
 *             "maxLength": 30
 *           },
 *           "name": {
 *             "type": "string",
 *             "maxLength": 100
 *           },
 *           "kind": {
 *             "type": "string",
 *             "enum": [
 *               "SEMESTER",
 *               "BLOCK3"
 *             ]
 *           },
 *           "parentPeriodId": {
 *             "type": "integer",
 *             "minimum": 1,
 *             "maximum": 2147483647,
 *             "nullable": true,
 *             "description": "Required for BLOCK3; null for SEMESTER. Block 3 lies within its parent semester."
 *           },
 *           "startDate": {
 *             "type": "string",
 *             "format": "date",
 *             "example": "2026-09-01"
 *           },
 *           "endDate": {
 *             "type": "string",
 *             "format": "date",
 *             "example": "2026-09-01"
 *           },
 *           "status": {
 *             "type": "string",
 *             "enum": [
 *               "PLANNED",
 *               "ACTIVE",
 *               "CLOSED",
 *               "ARCHIVED"
 *             ]
 *           },
 *           "ojt": {
 *             "type": "object",
 *             "minProperties": 1,
 *             "additionalProperties": false,
 *             "description": "Chỉ SEMESTER; thông tin vận hành OJT gắn với học kỳ, không tạo kỳ OJT riêng.",
 *             "properties": {
 *               "startDate": {
 *                 "type": "string",
 *                 "format": "date"
 *               },
 *               "endDate": {
 *                 "type": "string",
 *                 "format": "date"
 *               },
 *               "regStartDate": {
 *                 "type": "string",
 *                 "format": "date",
 *                 "nullable": true
 *               },
 *               "regEndDate": {
 *                 "type": "string",
 *                 "format": "date",
 *                 "nullable": true
 *               },
 *               "status": {
 *                 "type": "string",
 *                 "enum": [
 *                   "PLANNED",
 *                   "ACTIVE",
 *                   "CLOSED",
 *                   "ARCHIVED"
 *                 ]
 *               }
 *             }
 *           }
 *         },
 *         "required": [
 *           "academicYearId",
 *           "periodCode",
 *           "name",
 *           "kind",
 *           "startDate",
 *           "endDate"
 *         ],
 *         "example": {
 *           "academicYearId": 1,
 *           "periodCode": "FALL2026",
 *           "name": "Ky chuyen nganh Fall 2026",
 *           "kind": "SEMESTER",
 *           "startDate": "2026-09-01",
 *           "endDate": "2026-12-10",
 *           "status": "PLANNED"
 *         }
 *       },
 *       "CohortCreate": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "properties": {
 *           "cohortCode": {
 *             "type": "string",
 *             "maxLength": 20
 *           },
 *           "name": {
 *             "type": "string",
 *             "maxLength": 100
 *           },
 *           "enrollmentYear": {
 *             "type": "integer",
 *             "minimum": 1900,
 *             "maximum": 2200
 *           },
 *           "status": {
 *             "type": "string",
 *             "enum": [
 *               "PLANNED",
 *               "ACTIVE",
 *               "CLOSED",
 *               "ARCHIVED"
 *             ]
 *           },
 *           "groups": {
 *             "type": "array",
 *             "minItems": 4,
 *             "maxItems": 4,
 *             "items": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "required": [
 *                 "groupCode",
 *                 "entryAcademicPeriodId"
 *               ],
 *               "properties": {
 *                 "groupCode": {
 *                   "type": "string",
 *                   "enum": [
 *                     "A",
 *                     "B",
 *                     "C",
 *                     "D"
 *                   ]
 *                 },
 *                 "entryAcademicPeriodId": {
 *                   "type": "integer",
 *                   "minimum": 1,
 *                   "maximum": 2147483647
 *                 },
 *                 "curriculumPeriods": {
 *                   "type": "array",
 *                   "minItems": 10,
 *                   "maxItems": 10,
 *                   "description": "Explicit mapping of curriculum stages 0–9 to Spring/Summer/Fall calendar periods. Stage 0 must match entryAcademicPeriodId.",
 *                   "items": {
 *                     "type": "object",
 *                     "required": [
 *                       "semester",
 *                       "academicPeriodId"
 *                     ],
 *                     "properties": {
 *                       "semester": {
 *                         "type": "integer",
 *                         "minimum": 0,
 *                         "maximum": 9
 *                       },
 *                       "academicPeriodId": {
 *                         "type": "integer",
 *                         "minimum": 1
 *                       }
 *                     }
 *                   }
 *                 }
 *               }
 *             }
 *           }
 *         },
 *         "required": [
 *           "cohortCode",
 *           "name",
 *           "enrollmentYear",
 *           "groups"
 *         ],
 *         "example": {
 *           "cohortCode": "K22",
 *           "name": "Khoa 22",
 *           "enrollmentYear": 2026,
 *           "status": "ACTIVE",
 *           "groups": [
 *             {
 *               "groupCode": "A",
 *               "entryAcademicPeriodId": 1
 *             },
 *             {
 *               "groupCode": "B",
 *               "entryAcademicPeriodId": 2
 *             },
 *             {
 *               "groupCode": "C",
 *               "entryAcademicPeriodId": 3
 *             },
 *             {
 *               "groupCode": "D",
 *               "entryAcademicPeriodId": 4
 *             }
 *           ]
 *         }
 *       },
 *       "CohortPatch": {
 *         "type": "object",
 *         "minProperties": 1,
 *         "additionalProperties": false,
 *         "properties": {
 *           "cohortCode": {
 *             "type": "string",
 *             "maxLength": 20
 *           },
 *           "name": {
 *             "type": "string",
 *             "maxLength": 100
 *           },
 *           "enrollmentYear": {
 *             "type": "integer",
 *             "minimum": 1900,
 *             "maximum": 2200
 *           },
 *           "status": {
 *             "type": "string",
 *             "enum": [
 *               "PLANNED",
 *               "ACTIVE",
 *               "CLOSED",
 *               "ARCHIVED"
 *             ]
 *           },
 *           "groups": {
 *             "type": "array",
 *             "minItems": 1,
 *             "maxItems": 4,
 *             "items": {
 *               "type": "object",
 *               "additionalProperties": false,
 *               "required": [
 *                 "groupCode",
 *                 "entryAcademicPeriodId"
 *               ],
 *               "properties": {
 *                 "groupCode": {
 *                   "type": "string",
 *                   "enum": [
 *                     "A",
 *                     "B",
 *                     "C",
 *                     "D"
 *                   ]
 *                 },
 *                 "entryAcademicPeriodId": {
 *                   "type": "integer",
 *                   "minimum": 1,
 *                   "maximum": 2147483647
 *                 },
 *                 "curriculumPeriods": {
 *                   "type": "array",
 *                   "minItems": 10,
 *                   "maxItems": 10,
 *                   "description": "Explicit mapping of curriculum stages 0–9 to Spring/Summer/Fall calendar periods. Stage 0 must match entryAcademicPeriodId.",
 *                   "items": {
 *                     "type": "object",
 *                     "required": [
 *                       "semester",
 *                       "academicPeriodId"
 *                     ],
 *                     "properties": {
 *                       "semester": {
 *                         "type": "integer",
 *                         "minimum": 0,
 *                         "maximum": 9
 *                       },
 *                       "academicPeriodId": {
 *                         "type": "integer",
 *                         "minimum": 1
 *                       }
 *                     }
 *                   }
 *                 }
 *               }
 *             }
 *           }
 *         }
 *       },
 *       "AcademicPlacementPatch": {
 *         "type": "object",
 *         "additionalProperties": false,
 *         "required": [
 *           "reason"
 *         ],
 *         "properties": {
 *           "cohortId": {
 *             "type": "integer",
 *             "minimum": 1,
 *             "maximum": 2147483647
 *           },
 *           "groupCode": {
 *             "type": "string",
 *             "enum": [
 *               "A",
 *               "B",
 *               "C",
 *               "D"
 *             ]
 *           },
 *           "entryAcademicPeriodId": {
 *             "type": "integer",
 *             "minimum": 1,
 *             "maximum": 2147483647,
 *             "description": "Optional actual entry override. New cohort/group defaults to its configured entry semester."
 *           },
 *           "currentAcademicPeriodId": {
 *             "type": "integer",
 *             "minimum": 1,
 *             "maximum": 2147483647,
 *             "description": "Required for first placement; a regular semester or its Block 3."
 *           },
 *           "programId": {
 *             "type": "integer",
 *             "minimum": 1,
 *             "maximum": 2147483647
 *           },
 *           "reason": {
 *             "type": "string",
 *             "maxLength": 1000
 *           }
 *         },
 *         "example": {
 *           "cohortId": 1,
 *           "groupCode": "A",
 *           "currentAcademicPeriodId": 1,
 *           "reason": "Gan lo trinh dau nam hoc"
 *         }
 *       }
 *     }
 *   }
 * }
 */
export const schemasOpenApi = true;
