import { toUploadedFile } from '../../shared/upload';
import { type RequestHandler } from 'express';
import { uploadStudentCV } from '../../../modules/students/cv.service';

export const postStudentsMeCv: RequestHandler = async(req,res,next)=>{try{
 res.status(201).json({success:true,data:await uploadStudentCV(toUploadedFile(req.file!),(req as any).user)});
}catch(error){next(error);}};
