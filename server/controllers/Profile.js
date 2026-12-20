const mongoose = require("mongoose");
const Course = require("../models/Course");
const CourseProgress = require("../models/CourseProgress");
const Profile = require("../models/Profile");
const User = require("../models/User");
const { uploadImageToCloudinary } = require("../utils/imageUploader");
const { convertSecondsToDuration } = require("../utils/secToDuration");
// Method for updating a profile
exports.updateProfile = async (req, res) => {
	try {
	  const {
		firstName = "",
		lastName = "",
		dateOfBirth = "",
		about = "",
		contactNumber = "",
		gender = "",
	  } = req.body
	  const id = req.user.id
  
	  // Find the profile by id
	  const userDetails = await User.findById(id)
	  const profile = await Profile.findById(userDetails.additionalDetails)
  
	  const user = await User.findByIdAndUpdate(id, {
		firstName,
		lastName,
	  })
	  await user.save()
  
	  // Update the profile fields
	  profile.dateOfBirth = dateOfBirth
	  profile.about = about
	  profile.contactNumber = contactNumber
	  profile.gender = gender
  
	  // Save the updated profile
	  await profile.save()
  
	  // Find the updated user details
	  const updatedUserDetails = await User.findById(id)
		.populate("additionalDetails")
		.exec()
  
	  return res.json({
		success: true,
		message: "Profile updated successfully",
		updatedUserDetails,
	  })
	} catch (error) {
	  console.log(error)
	  return res.status(500).json({
		success: false,
		error: error.message,
	  })
	}
  }
  

exports.deleteAccount = async (req, res) => {
	try {
		// TODO: Find More on Job Schedule
		// const job = schedule.scheduleJob("10 * * * * *", function () {
		// 	console.log("The answer to life, the universe, and everything!");
		// });
		// console.log(job);
		console.log("Printing ID: ", req.user.id);
		const id = req.user.id;
		
		const user = await User.findById({ _id: id });
		if (!user) {
			return res.status(404).json({
				success: false,
				message: "User not found",
			});
		}
		// Delete Assosiated Profile with the User
		await Profile.findByIdAndDelete({ _id: user.additionalDetails });
		// TODO: Unenroll User From All the Enrolled Courses
		// Now Delete User
		await User.findByIdAndDelete({ _id: id });
		res.status(200).json({
			success: true,
			message: "User deleted successfully",
		});
	} catch (error) {
		console.log(error);
		res
			.status(500)
			.json({ success: false, message: "User Cannot be deleted successfully" });
	}
};

exports.getAllUserDetails = async (req, res) => {
	try {
		const id = req.user.id;
		const userDetails = await User.findById(id)
			.select("-password -token")
			.populate("additionalDetails")
			.lean();
		res.status(200).json({
			success: true,
			message: "User Data fetched successfully",
			data: userDetails,
		});
	} catch (error) {
		return res.status(500).json({
			success: false,
			message: error.message,
		});
	}
};

exports.updateDisplayPicture = async (req, res) => {
    try {
      const displayPicture = req.files.displayPicture
      const userId = req.user.id
      const image = await uploadImageToCloudinary(
        displayPicture,
        process.env.FOLDER_NAME,
        1000,
        1000
      )
      const updatedProfile = await User.findByIdAndUpdate(
        { _id: userId },
        { image: image.secure_url },
        { new: true }
      )
      res.send({
        success: true,
        message: `Image Updated successfully`,
        data: updatedProfile,
      })
    } catch (error) {
      return res.status(500).json({
        success: false,
        message: error.message,
      })
    }
};
  
exports.getEnrolledCourses = async (req, res) => {
	try {
		const userId = req.user.id;
		const [user, progressList] = await Promise.all([
			User.findById(userId)
				.select("courses")
				.populate({
					path: "courses",
					select: "-studentsEnrolled -ratingAndReviews",
					populate: {
						path: "courseContent",
						populate: { path: "subSection", select: "title timeDuration" },
					},
				})
				.lean(),
			// All of the user's progress in one query instead of one per course
			CourseProgress.find({ userId }).lean(),
		]);

		if (!user) {
			return res.status(400).json({
				success: false,
				message: `Could not find user with id: ${userId}`,
			});
		}

		const completedByCourse = new Map();
		for (const progress of progressList) {
			const key = String(progress.courseID);
			// Keep the first document per course, as findOne did
			if (!completedByCourse.has(key)) {
				completedByCourse.set(key, progress.completedVideos?.length ?? 0);
			}
		}

		for (const course of user.courses) {
			const lectures = course.courseContent.flatMap((section) => section.subSection);
			const seconds = lectures.reduce(
				(total, lecture) => total + parseInt(lecture.timeDuration),
				0
			);
			const completed = completedByCourse.get(String(course._id)) ?? 0;
			course.totalDuration = convertSecondsToDuration(seconds);
			// Percentage rounded to 2 decimal places
			course.progressPercentage = lectures.length
				? Math.round((completed / lectures.length) * 100 * 100) / 100
				: 100;
		}

		return res.status(200).json({
			success: true,
			data: user.courses,
		});
	} catch (error) {
		return res.status(500).json({
			success: false,
			message: error.message,
		});
	}
};

exports.instructorDashboard = async (req, res) => {
	try {
		// Count students in MongoDB rather than loading every student id
		const courses = await Course.aggregate([
			{ $match: { instructor: new mongoose.Types.ObjectId(req.user.id) } },
			{ $sort: { _id: 1 } },
			{
				$project: {
					courseName: 1,
					courseDescription: 1,
					price: 1,
					totalStudentsEnrolled: { $size: { $ifNull: ["$studentsEnrolled", []] } },
				},
			},
		]);

		res.status(200).json({
			courses: courses.map(({ price, ...course }) => ({
				...course,
				totalAmountGenerated: course.totalStudentsEnrolled * price,
			})),
		});
	} catch (error) {
		console.error(error);
		res.status(500).json({ message: "Internal Server Error" });
	}
};
