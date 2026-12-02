const { PassThrough } = require('stream');
const cloudinary = require('../config/cloudinary');
const { uploadProfileImage } = require('../controllers/profileController');
const User = require('../models/User');

describe('profile image replacement', () => {
  let uploadedAsset;
  let uploadStream;
  let destroy;
  let findByIdAndUpdate;
  let events;

  const createResponse = () => {
    const response = {};
    response.status = jest.fn((status) => {
      response.statusCode = status;
      return response;
    });
    response.json = jest.fn((body) => {
      response.body = body;
      return response;
    });
    return response;
  };

  beforeEach(() => {
    uploadedAsset = {
      public_id: 'new-profile',
      secure_url: 'https://images.example/new-profile'
    };
    events = [];
    jest.spyOn(cloudinary, 'config').mockReturnValue({
      cloud_name: 'test',
      api_key: 'test',
      api_secret: 'test'
    });
    uploadStream = jest.spyOn(cloudinary.uploader, 'upload_stream').mockImplementation(
      (options, callback) => {
        events.push('upload');
        const stream = new PassThrough();
        setImmediate(() => callback(null, uploadedAsset));
        return stream;
      }
    );
    destroy = jest.spyOn(cloudinary.uploader, 'destroy').mockImplementation(async (publicId) => {
      events.push(`delete:${publicId}`);
      return { result: 'ok' };
    });
    findByIdAndUpdate = jest.spyOn(User, 'findByIdAndUpdate').mockImplementation(async () => {
      events.push('database');
      return { profileImage: uploadedAsset.secure_url };
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const createRequest = () => ({
    file: { buffer: Buffer.from('new image') },
    user: { _id: '507f1f77bcf86cd799439011', profileImagePublicId: 'old-profile' }
  });

  it('saves the new image before deleting the previous Cloudinary asset', async () => {
    const response = createResponse();

    await uploadProfileImage(createRequest(), response);

    expect(response.statusCode).toBe(200);
    expect(findByIdAndUpdate).toHaveBeenCalledWith(
      '507f1f77bcf86cd799439011',
      {
        profileImage: uploadedAsset.secure_url,
        profileImagePublicId: uploadedAsset.public_id
      },
      { new: true, runValidators: true }
    );
    expect(events).toEqual(['upload', 'database', 'delete:old-profile']);
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('cleans up the newly uploaded asset when saving the profile fails', async () => {
    const response = createResponse();
    findByIdAndUpdate.mockRejectedValueOnce(new Error('database unavailable'));
    jest.spyOn(console, 'error').mockImplementation(() => {});

    await uploadProfileImage(createRequest(), response);

    expect(response.statusCode).toBe(500);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(destroy).toHaveBeenCalledWith('new-profile', {
      resource_type: 'image',
      type: 'upload'
    });
    expect(events).not.toContain('delete:old-profile');
  });

  it('reports a successful update even if deleting the old asset fails', async () => {
    const response = createResponse();
    destroy.mockRejectedValueOnce(new Error('Cloudinary unavailable'));
    jest.spyOn(console, 'error').mockImplementation(() => {});

    await uploadProfileImage(createRequest(), response);

    expect(response.statusCode).toBe(200);
    expect(response.body.profileImage).toBe(uploadedAsset.secure_url);
    expect(findByIdAndUpdate).toHaveBeenCalledTimes(1);
    expect(destroy).toHaveBeenCalledWith('old-profile', {
      resource_type: 'image',
      type: 'upload'
    });
  });
});
