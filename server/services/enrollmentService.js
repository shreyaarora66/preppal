const crypto = require("crypto");
const mongoose = require("mongoose");
const Course = require("../models/Course");
const User = require("../models/User");
const CourseProgress = require("../models/CourseProgress");
const mailSender = require("../utils/mailSender");
const { courseEnrollmentEmail } = require("../mail/templates/courseEnrollmentEmail");

class CourseNotFoundError extends Error {
  constructor(courseId) {
    super(`Course not found: ${courseId}`);
    this.status = 404;
  }
}

// The same student and course always give the same id, so two simultaneous
// requests cannot create two progress documents
const progressIdFor = (userId, courseId) =>
  new mongoose.Types.ObjectId(
    crypto.createHash("sha256").update(`${userId}:${courseId}`).digest("hex").slice(0, 24)
  );

const getOrCreateProgress = async (userId, courseId) => {
  const key = { userId, courseID: courseId };
  const existing = await CourseProgress.findOne(key).select("_id").lean();
  if (existing) return existing._id;
  try {
    const created = await CourseProgress.create({
      _id: progressIdFor(userId, courseId),
      ...key,
      completedVideos: [],
    });
    return created._id;
  } catch (error) {
    if (error.code === 11000) return progressIdFor(userId, courseId);
    throw error;
  }
};

// Safe to repeat: a double click or a retry never enrolls twice, and a retry
// completes an enrollment that was interrupted halfway.
const enrollInCourse = async (userId, courseId) => {
  const course = await Course.findById(courseId).select("courseName").lean();
  if (!course) throw new CourseNotFoundError(courseId);

  const progressId = await getOrCreateProgress(userId, courseId);
  const student = await User.findByIdAndUpdate(
    userId,
    { $addToSet: { courses: courseId, courseProgress: progressId } },
    { new: true }
  )
    .select("email firstName lastName")
    .lean();
  if (!student) throw new Error("Student account not found");

  // Only one of several simultaneous requests matches, so only one email is sent
  const { modifiedCount } = await Course.updateOne(
    { _id: courseId, studentsEnrolled: { $ne: userId } },
    { $addToSet: { studentsEnrolled: userId } }
  );
  if (modifiedCount === 1) {
    mailSender(
      student.email,
      `Successfully Enrolled into ${course.courseName}`,
      courseEnrollmentEmail(course.courseName, `${student.firstName} ${student.lastName}`)
    );
  }
};

exports.enrollInCourses = async (userId, courseIds) => {
  for (const courseId of courseIds) await enrollInCourse(userId, courseId);
};
