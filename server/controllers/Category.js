const Category = require("../models/Category");
const Course = require("../models/Course");
const { cachedJson, clearCache } = require("../utils/cache");

// Only what a course card needs; leaves out large arrays such as studentsEnrolled
const COURSE_CARD_FIELDS =
	"courseName courseDescription thumbnail price branch category instructor ratingAndReviews createdAt";

function getRandomInt(max) {
    return Math.floor(Math.random() * max)
  }

exports.createCategory = async (req, res) => {
	try {
		const { name, description } = req.body;
		if (!name) {
			return res
				.status(400)
				.json({ success: false, message: "All fields are required" });
		}
		await Category.create({
			name: name,
			description: description,
		});
		clearCache();
		return res.status(200).json({
			success: true,
			message: "Categorys Created Successfully",
		});
	} catch (error) {
		return res.status(500).json({
			success: true,
			message: error.message,
		});
	}
};

exports.showAllCategories = async (req, res) => {
	try {
		const json = await cachedJson("categories", async () => ({
			success: true,
			data: await Category.find({}).lean(),
		}));
		res.status(200).type("json").send(json);
	} catch (error) {
		return res.status(500).json({
			success: false,
			message: error.message,
		});
	}
};

//categoryPageDetails 

const loadCategoryPage = async (categoryId) => {
	const selectedCategory = await Category.findById(categoryId)
		.populate({
			path: "courses",
			match: { status: "Published" },
			select: COURSE_CARD_FIELDS,
			populate: { path: "ratingAndReviews", select: "rating" },
		})
		.lean();
	if (!selectedCategory || selectedCategory.courses.length === 0) return null;

	const [otherIds, mostSellingCourses] = await Promise.all([
		Category.find({ _id: { $ne: categoryId } }).select("_id").lean(),
		Course.find({ status: "Published" })
			.select(COURSE_CARD_FIELDS)
			.limit(10)
			.populate({ path: "instructor", select: "firstName lastName image" })
			.lean(),
	]);

	// One random category other than the selected one, if there is any
	const differentCategory = otherIds.length
		? await Category.findById(otherIds[getRandomInt(otherIds.length)]._id)
				.populate({
					path: "courses",
					match: { status: "Published" },
					select: COURSE_CARD_FIELDS,
				})
				.lean()
		: null;

	return {
		success: true,
		data: { selectedCategory, differentCategory, mostSellingCourses },
	};
};

exports.categoryPageDetails = async (req, res) => {
	try {
		const { categoryId } = req.body;
		const json = await cachedJson(`categoryPage:${categoryId}`, () =>
			loadCategoryPage(categoryId)
		);
		if (!json) {
			return res.status(404).json({
				success: false,
				message: "Category not found or it has no published courses",
			});
		}
		res.status(200).type("json").send(json);
	} catch (error) {
		return res.status(500).json({
			success: false,
			message: "Internal server error",
			error: error.message,
		});
	}
};
