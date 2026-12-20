const cloudinary = require('cloudinary').v2
const fs = require('fs/promises')


exports.uploadImageToCloudinary  = async (file, folder, height, quality) => {
    const options = {folder};
    if(height) {
        options.height = height;
    }
    if(quality) {
        options.quality = quality;
    }
    options.resource_type = "auto";

    try {
        return await cloudinary.uploader.upload(file.tempFilePath, options);
    } finally {
        // express-fileupload never removes its temp files, so the disk would fill up
        await fs.unlink(file.tempFilePath).catch(() => {});
    }
}