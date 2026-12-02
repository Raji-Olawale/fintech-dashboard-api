const multer = require('multer');

const allowedMimeTypes = ['video/mp4', 'video/webm', 'video/quicktime'];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 1,
    fields: 0
  },
  fileFilter: (req, file, callback) => {
    if (!allowedMimeTypes.includes(file.mimetype)) {
      const error = new Error('Only MP4, WebM and MOV videos are allowed');
      error.statusCode = 400;
      return callback(error);
    }

    return callback(null, true);
  }
});

const videoUpload = (req, res, next) => {
  upload.single('video')(req, res, (error) => {
    if (!error) {
      return next();
    }

    const message = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE'
      ? 'File is too large. Maximum size is 25 MB.'
      : error.message;
    return res.status(error.statusCode || 400).json({ message });
  });
};

module.exports = videoUpload;
