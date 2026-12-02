jest.mock('child_process', () => ({
  ...jest.requireActual('child_process'),
  spawn: jest.fn()
}));

const { EventEmitter } = require('events');
const { PassThrough } = require('stream');
const childProcess = require('child_process');
const cloudinary = require('../config/cloudinary');
const { uploadVerificationVideo } = require('../controllers/videoController');
const fileType = require('file-type');
const User = require('../models/User');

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

describe('verification video controller validation', () => {
  let uploadedAsset;
  let destroy;
  let findOneAndUpdate;
  let uploadStream;

  beforeEach(() => {
    uploadedAsset = {
      public_id: 'new-verification-video',
      resource_type: 'video',
      type: 'authenticated',
      format: 'mp4',
      bytes: 12,
      duration: 30
    };
    jest.spyOn(cloudinary, 'config').mockReturnValue({
      cloud_name: 'test',
      api_key: 'test',
      api_secret: 'test'
    });
    uploadStream = jest.spyOn(cloudinary.uploader, 'upload_stream').mockImplementation(
      (options, callback) => {
        const stream = new PassThrough();
        setImmediate(() => callback(null, uploadedAsset));
        return stream;
      }
    );
    destroy = jest.spyOn(cloudinary.uploader, 'destroy').mockResolvedValue({ result: 'ok' });
    findOneAndUpdate = jest.spyOn(User, 'findOneAndUpdate').mockResolvedValue({ _id: 'user-id' });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const mockVideoValidation = (duration = 30) => {
    jest.spyOn(fileType, 'fromBuffer').mockResolvedValue({ mime: 'video/mp4', ext: 'mp4' });
    childProcess.spawn.mockImplementation(() => {
      const probe = new EventEmitter();
      probe.stdout = new PassThrough();
      probe.stdin = new PassThrough();
      probe.kill = jest.fn();
      process.nextTick(() => {
        probe.stdout.end(JSON.stringify({ format: { duration: String(duration) } }));
        probe.emit('close', 0);
      });
      return probe;
    });
  };

  const createUploadRequest = (verificationVideo = { status: 'not_submitted' }) => ({
    user: { _id: '507f1f77bcf86cd799439011', verificationVideo },
    file: {
      buffer: Buffer.from('video file bytes'),
      size: 12,
      mimetype: 'video/mp4'
    }
  });

  it('rejects a request without a video file', async () => {
    const response = createResponse();

    await uploadVerificationVideo({ user: { _id: '507f1f77bcf86cd799439011' } }, response);

    expect(response.statusCode).toBe(400);
    expect(response.body.message).toMatch(/No video uploaded/);
  });

  it('rejects a video submission while another submission is pending review', async () => {
    const response = createResponse();
    const request = {
      user: {
        _id: '507f1f77bcf86cd799439011',
        verificationVideo: { status: 'pending_review' }
      },
      file: {
        buffer: Buffer.from('not a video'),
        size: 11,
        mimetype: 'video/mp4'
      }
    };

    await uploadVerificationVideo(request, response);

    expect(response.statusCode).toBe(409);
    expect(response.body.verificationStatus).toBe('pending_review');
  });

  it('rejects a non-video file with a video MIME type', async () => {
    const response = createResponse();
    const request = {
      user: {
        _id: '507f1f77bcf86cd799439011',
        verificationVideo: { status: 'not_submitted' }
      },
      file: {
        buffer: Buffer.from('not a video'),
        size: 11,
        mimetype: 'video/mp4'
      }
    };

    await uploadVerificationVideo(request, response);

    expect(response.statusCode).toBe(400);
    expect(response.body.message).toBe('Video content does not match the submitted file type.');
  });

  it('stores private video metadata without returning its private location', async () => {
    mockVideoValidation();
    const response = createResponse();

    await uploadVerificationVideo(createUploadRequest(), response);

    expect(response.statusCode).toBe(201);
    expect(response.body).toEqual({
      message: 'Verification video submitted successfully',
      verificationStatus: 'pending_review'
    });
    expect(uploadStream).toHaveBeenCalledWith(
      {
        folder: 'fintech-dashboard/verification-videos',
        resource_type: 'video',
        type: 'authenticated'
      },
      expect.any(Function)
    );
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: '507f1f77bcf86cd799439011' }),
      {
        $set: {
          verificationVideo: expect.objectContaining({
            publicId: 'new-verification-video',
            resourceType: 'video',
            deliveryType: 'authenticated',
            format: 'mp4',
            fileSize: 12,
            duration: 30,
            status: 'pending_review',
            uploadedAt: expect.any(Date)
          })
        }
      },
      { new: true, runValidators: true }
    );
    expect(response.body).not.toHaveProperty('publicId');
    expect(response.body).not.toHaveProperty('url');
  });

  it('cleans up the uploaded video when saving metadata fails', async () => {
    mockVideoValidation();
    findOneAndUpdate.mockRejectedValueOnce(new Error('database unavailable'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const response = createResponse();

    await uploadVerificationVideo(createUploadRequest(), response);

    expect(response.statusCode).toBe(500);
    expect(destroy).toHaveBeenCalledWith('new-verification-video', {
      resource_type: 'video',
      type: 'authenticated'
    });
  });

  it('cleans up an uploaded video rejected by Cloudinary duration metadata', async () => {
    mockVideoValidation();
    uploadedAsset.duration = 61;
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const response = createResponse();

    await uploadVerificationVideo(createUploadRequest(), response);

    expect(response.statusCode).toBe(400);
    expect(response.body.message).toMatch(/60 seconds or shorter/);
    expect(findOneAndUpdate).not.toHaveBeenCalled();
    expect(destroy).toHaveBeenCalledWith('new-verification-video', {
      resource_type: 'video',
      type: 'authenticated'
    });
  });

  it('rejects a video longer than 60 seconds before uploading it', async () => {
    mockVideoValidation(61);
    const response = createResponse();

    await uploadVerificationVideo(createUploadRequest(), response);

    expect(response.statusCode).toBe(400);
    expect(response.body.message).toMatch(/60 seconds or shorter/);
    expect(uploadStream).not.toHaveBeenCalled();
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('deletes a previously rejected video only after saving the replacement', async () => {
    mockVideoValidation();
    const events = [];
    findOneAndUpdate.mockImplementation(async () => {
      events.push('database');
      return { _id: 'user-id' };
    });
    destroy.mockImplementation(async (publicId) => {
      events.push(`delete:${publicId}`);
      return { result: 'ok' };
    });
    const response = createResponse();

    await uploadVerificationVideo(
      createUploadRequest({ status: 'rejected', publicId: 'old-verification-video' }),
      response
    );

    expect(response.statusCode).toBe(201);
    expect(events).toEqual(['database', 'delete:old-verification-video']);
  });
});
