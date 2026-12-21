use tauri::{
    webview::WebviewBuilder,
    window::{Color, WindowBuilder},
    App, PhysicalPosition, Rect, WebviewUrl, WindowEvent,
};

const HOME: &str = "vendas/";

/// Create one native window and one application WebView. React owns tabs and split panes.
pub(crate) fn setup(app: &mut App) -> Result<(), Box<dyn std::error::Error>> {
    let config = &app.config().app.windows[0];
    let window = WindowBuilder::from_config(app, config)?
        .background_color(Color(39, 35, 54, 255))
        .visible(false)
        .build()?;

    let webview = window.add_child(
        WebviewBuilder::new("main", WebviewUrl::App(HOME.into()))
            .background_color(Color(39, 35, 54, 255))
            .zoom_hotkeys_enabled(false),
        PhysicalPosition::new(0, 0),
        window.inner_size()?,
    )?;

    let resize_webview = webview.clone();
    window.on_window_event(move |event| {
        if matches!(
            event,
            WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. }
        ) {
            if let Ok(size) = resize_webview.window().inner_size() {
                let bounds = Rect {
                    position: PhysicalPosition::new(0, 0).into(),
                    size: size.into(),
                };
                let _ = resize_webview.set_bounds(bounds);
            }
        }
    });

    window.show()?;
    webview.set_focus()?;
    Ok(())
}
