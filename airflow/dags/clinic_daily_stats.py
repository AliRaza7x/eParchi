import sys
import pendulum
from airflow import DAG
from airflow.operators.python import PythonOperator

sys.path.insert(0, "/opt/eparchi")


def build_daily_stats():
    import stats
    stats.refresh()


with DAG(
    dag_id="clinic_daily_stats",
    description="Every night, turn yesterday's clinic events into daily statistics for the dashboard",
    schedule="5 0 * * *",
    start_date=pendulum.datetime(2026, 1, 1, tz="Asia/Karachi"),
    catchup=False,
    tags=["eparchi"],
) as dag:
    PythonOperator(task_id="build_daily_stats", python_callable=build_daily_stats)
