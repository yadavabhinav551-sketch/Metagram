package com.calculator.app

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.widget.FrameLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import kotlin.math.hypot

class MetagramFloatingHButton(
    private val activity: AppCompatActivity,
    private val container: FrameLayout,
    private val prefKeyPrefix: String
) {
    private val prefs = activity.getSharedPreferences("metagram_h_button_prefs", Context.MODE_PRIVATE)
    private var hButtonView: TextView? = null

    @SuppressLint("ClickableViewAccessibility")
    fun attach() {
        if (hButtonView != null) return

        val sizeDp = 44
        val sizePx = TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            sizeDp.toFloat(),
            activity.resources.displayMetrics
        ).toInt()

        val bgDrawable = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(Color.parseColor("#B3111B21"))
            setStroke(2, Color.parseColor("#80FFFFFF"))
        }

        val button = TextView(activity).apply {
            text = "H"
            textSize = 20f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            background = bgDrawable
            elevation = TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                6f,
                activity.resources.displayMetrics
            )
        }

        val defaultMarginLeft = TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            16f,
            activity.resources.displayMetrics
        ).toInt()
        val defaultMarginTop = TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            90f,
            activity.resources.displayMetrics
        ).toInt()

        val savedLeft = prefs.getInt("${prefKeyPrefix}_x", defaultMarginLeft)
        val savedTop = prefs.getInt("${prefKeyPrefix}_y", defaultMarginTop)

        val params = FrameLayout.LayoutParams(sizePx, sizePx).apply {
            gravity = Gravity.TOP or Gravity.START
            leftMargin = savedLeft
            topMargin = savedTop
        }

        button.layoutParams = params

        var initialX = 0
        var initialY = 0
        var touchDownX = 0f
        var touchDownY = 0f
        var isDragging = false

        button.setOnTouchListener { v, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = (v.layoutParams as FrameLayout.LayoutParams).leftMargin
                    initialY = (v.layoutParams as FrameLayout.LayoutParams).topMargin
                    touchDownX = event.rawX
                    touchDownY = event.rawY
                    isDragging = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dX = (event.rawX - touchDownX).toInt()
                    val dY = (event.rawY - touchDownY).toInt()
                    if (hypot(dX.toDouble(), dY.toDouble()) > 10) {
                        isDragging = true
                    }
                    if (isDragging) {
                        val maxLeft = container.width - sizePx
                        val maxTop = container.height - sizePx
                        val newLeft = (initialX + dX).coerceIn(0, maxOf(0, maxLeft))
                        val newTop = (initialY + dY).coerceIn(0, maxOf(0, maxTop))
                        val lp = v.layoutParams as FrameLayout.LayoutParams
                        lp.leftMargin = newLeft
                        lp.topMargin = newTop
                        v.layoutParams = lp
                    }
                    true
                }
                MotionEvent.ACTION_UP -> {
                    val lp = v.layoutParams as FrameLayout.LayoutParams
                    if (isDragging) {
                        prefs.edit()
                            .putInt("${prefKeyPrefix}_x", lp.leftMargin)
                            .putInt("${prefKeyPrefix}_y", lp.topMargin)
                            .apply()
                    } else {
                        Log.i("METAGRAM_FLOATING_H", "Floating H Button tapped in $prefKeyPrefix -> Locking Calculator")
                        val intent = Intent(activity, MainActivity::class.java).apply {
                            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
                            putExtra("lock_calculator", true)
                        }
                        activity.startActivity(intent)
                        activity.finish()
                    }
                    true
                }
                else -> false
            }
        }

        container.addView(button)
        hButtonView = button
    }

    fun updateBounds() {
        val button = hButtonView ?: return
        val lp = button.layoutParams as? FrameLayout.LayoutParams ?: return
        val sizePx = button.width.takeIf { it > 0 } ?: TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            44f,
            activity.resources.displayMetrics
        ).toInt()
        val maxLeft = container.width - sizePx
        val maxTop = container.height - sizePx
        if (maxLeft > 0 && maxTop > 0) {
            val clampedLeft = lp.leftMargin.coerceIn(0, maxLeft)
            val clampedTop = lp.topMargin.coerceIn(0, maxTop)
            if (clampedLeft != lp.leftMargin || clampedTop != lp.topMargin) {
                lp.leftMargin = clampedLeft
                lp.topMargin = clampedTop
                button.layoutParams = lp
            }
        }
    }
}
