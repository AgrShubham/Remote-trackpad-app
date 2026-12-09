# -*- mode: python ; coding: utf-8 -*-


a = Analysis(
    ['server_app.py'],
    pathex=[],
    binaries=[],
    datas=[('templates', 'templates'), ('static', 'static'), ('app_icon.ico', '.'), ('app_icon.png', '.')],
    hiddenimports=[
        'gevent',
        'gevent.socket',
        'gevent.ssl',
        'geventwebsocket',
        'engineio.async_drivers.gevent',
        'rmserver',
        'rmserver.network.worker',
        'numpy',
        'pyvirtualcam',
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='RemoteMouseServer',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon='app_icon.ico',
)
