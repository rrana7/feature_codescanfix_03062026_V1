import sys
import os
import zipfile
import subprocess
import shutil

def create_obfuscated_package():
    # Set pyarmor configuration
    subprocess.run(['pyarmor', 'cfg', 'restrict_module=0'])
    
    # Run pyarmor command
    subprocess.run(['pyarmor', 'gen', '--platform', 'linux.x86_64', 'app.py'])
    
    # Read the obfuscated code from dist/app.py
    with open('dist/app.py', 'r') as f:
        obfuscated_code = f.read()
    
    # Write the loader script
    with open('obfuscated_app.py', 'w') as f:
        f.write(obfuscated_code)
    
    print("Created obfuscated_app.py")
    
    # Move pyarmor_runtime_000000 folder to root directory
    runtime_src = os.path.join('dist', 'pyarmor_runtime_000000')
    if os.path.exists(runtime_src):
        # If the folder already exists in root, remove it first
        if os.path.exists('pyarmor_runtime_000000'):
            shutil.rmtree('pyarmor_runtime_000000')
        # Move the folder to root
        shutil.move(runtime_src, '.')
        print("Moved pyarmor_runtime_000000 to root directory")
    
    # Clean up dist directory
    if os.path.exists('dist'):
        shutil.rmtree('dist')

if __name__ == "__main__":
    create_obfuscated_package()
