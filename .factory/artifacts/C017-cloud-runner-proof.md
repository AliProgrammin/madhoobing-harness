# Cloud runner upgrade proof

- EC2 instance `i-0818afbc262c8dc99` changed from t3.xlarge to m7i.2xlarge. The same elastic IP, EBS volume, instance role, and CloudFront origin remain in place.
- The runner reports 8 CPUs, 32,309,460 KiB memory, and 67 GiB free disk space.
- Project revisions, dirty paths, pane locations, resume IDs, and service definitions were recorded before the stop. No credential value was recorded.
- Five saved interactive Claude conversations resumed. Three used exact recorded IDs. Two Orbit work sessions used the two saved work-profile IDs and were stopped at their waiting prompts. They made no source, registry, or ECS change.
- The startup service restores the three unattended tmux sessions before the bridge and ttyd. Running it twice preserves every pane and process ID.
- Harness, bridge, ttyd, and the three project Herdr services are enabled and active. The unused distro ttyd service was disabled because it competed with the intended factory ttyd on port 7681.
- The public Harness and the existing madhoobdev preview return HTTP 200 after the restart.

The original direct work sessions are restored. The separate unattended sessions start their configured Claude process on boot. A fresh agent turn is needed only when a new task is assigned.
