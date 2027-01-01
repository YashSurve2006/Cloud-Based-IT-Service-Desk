module.exports = {
  apps: [
    {
      name: 'clouddesk-api',
      cwd: '/opt/clouddesk/backend',
      script: 'src/server.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '384M',
      watch: false,
      env: {
        NODE_ENV: 'production',
      },
      out_file: '/var/log/clouddesk/api-out.log',
      error_file: '/var/log/clouddesk/api-err.log',
      merge_logs: true,
      time: false,
    },
  ],
};
